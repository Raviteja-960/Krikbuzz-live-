import asyncio
import json
import re
from dataclasses import dataclass
from typing import Any, Callable, Dict, Optional
from google import genai
from google.genai import types
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.database import SessionLocal
from app.core.logging import logger
from app.models import AICommentary, Ball, Innings, Match, Team
from app.schemas.cricket import BallEvent
from app.services.cricket_engine import (
    compute_batting_and_bowling_cards,
    compute_run_rate,
    format_overs,
)


class ModerationUnavailableError(Exception):
    """Raised when AI moderation fails, times out, or is unconfigured."""


@dataclass
class ModerationResult:
    allowed: bool
    reason: str
    provider: str


# High-confidence local severe-abuse prefilter (instant 422 before external call)
_SEVERE_ABUSE_PATTERN = re.compile(
    r"\b(kill\s+yourself|kys|idiot|moron|stupid\s+bitch|fuck\s+you|fucker|asshole|bastard|slut|whore|cunt|nigger|faggot|chutiya|madarchod|behenchod|bhosdike)\b",
    re.IGNORECASE,
)


def _extract_json_object(raw_text: str) -> Optional[Dict[str, Any]]:
    text = raw_text.strip()
    if text.startswith("```"):
        text = re.sub(r"^```(?:json)?\s*", "", text)
        text = re.sub(r"\s*```$", "", text)
    try:
        data = json.loads(text)
        return data if isinstance(data, dict) else None
    except Exception:
        match = re.search(r"\{.*\}", text, re.DOTALL)
        if not match:
            return None
        try:
            data = json.loads(match.group(0))
            return data if isinstance(data, dict) else None
        except Exception:
            return None


class AIService:
    """
    Central Google Gemini integration for:
    1. Chat abuse moderation (strict fail-closed on AI error/timeout)
    2. Asynchronous ball-by-ball commentary (strictly ball data only, non-blocking)
    3. Grounded 'Ask the Match' Q&A (computed DB statistics only)
    4. End-of-innings 3-bullet highlights (G2)
    """

    def __init__(self) -> None:
        self._commentary_semaphore = asyncio.Semaphore(3)
        self._tasks: set[asyncio.Task] = set()
        self.db_session_factory = SessionLocal
        self._cached_api_key: str = ""
        self._cached_client: Optional[genai.Client] = None

    def _build_client(self) -> Optional[genai.Client]:
        settings = get_settings()
        api_key = settings.gemini_api_key.strip()
        if not api_key:
            return None
        if self._cached_client is not None and self._cached_api_key == api_key:
            return self._cached_client
        self._cached_client = genai.Client(api_key=api_key)
        self._cached_api_key = api_key
        return self._cached_client

    async def _generate_text(self, prompt: str, timeout_seconds: float = 6.0, temperature: float = 0.2) -> str:
        settings = get_settings()
        client = self._build_client()
        if client is None:
            raise ModerationUnavailableError("GEMINI_API_KEY is not configured")

        def _call() -> str:
            response = client.models.generate_content(
                model=settings.gemini_model,
                contents=prompt,
                config=types.GenerateContentConfig(temperature=temperature),
            )
            return (response.text or "").strip()

        return await asyncio.wait_for(asyncio.to_thread(_call), timeout=timeout_seconds)

    async def moderate_chat_message(self, text: str) -> ModerationResult:
        """
        Moderate a fan chat message via Gemini.
        Fail-closed: raises ModerationUnavailableError if Gemini is unconfigured, times out, or errors.
        """
        if _SEVERE_ABUSE_PATTERN.search(text):
            return ModerationResult(
                allowed=False,
                reason="Message contains abusive or harassing language.",
                provider="safety_filter",
            )

        prompt = (
            "You are a live sports fan-chat moderator. Classify the following cricket fan message.\n"
            "Block (allowed=false) ONLY if it contains abuse, hate speech, slurs, profanity/insults directed at people, "
            "threats, harassment, spam/scam links, or explicit sexual content.\n"
            "Allow normal cricket reactions, banter, cheering, or frustration about shots/umpires.\n"
            "Respond strictly in JSON with keys 'allowed' (boolean) and 'reason' (short string).\n\n"
            f"Message: {json.dumps(text)}"
        )

        try:
            raw = await self._generate_text(prompt, timeout_seconds=5.0, temperature=0.0)
        except asyncio.TimeoutError as exc:
            raise ModerationUnavailableError("AI moderation timed out") from exc
        except ModerationUnavailableError:
            raise
        except Exception as exc:
            logger.warning("Gemini moderation call failed: %s", exc)
            raise ModerationUnavailableError("AI moderation service failed") from exc

        parsed = _extract_json_object(raw)
        if not parsed or not isinstance(parsed.get("allowed"), bool):
            raise ModerationUnavailableError("AI moderation returned an invalid response")

        return ModerationResult(
            allowed=parsed["allowed"],
            reason=str(parsed.get("reason") or ("Approved" if parsed["allowed"] else "Abusive content")),
            provider="gemini",
        )

    async def generate_ball_commentary(
        self,
        match_id: str,
        ball_event: BallEvent,
        on_ready: Optional[Callable[[str, int, str, str], Any]] = None,
    ) -> None:
        """Generate one concise AI commentary line strictly from ball_event data without blocking live feed."""
        async with self._commentary_semaphore:
            ball_facts = {
                "over": ball_event.over_number,
                "ball_in_over": ball_event.ball_in_over,
                "innings": ball_event.innings_number,
                "batter": ball_event.batter_name,
                "bowler": ball_event.bowler_name,
                "runs_batter": ball_event.runs_batter,
                "extra_type": ball_event.extra_type,
                "extra_runs": ball_event.extra_runs,
                "total_runs": ball_event.total_runs,
                "is_legal": ball_event.is_legal,
                "is_wicket": ball_event.is_wicket,
                "wicket_type": ball_event.wicket_type,
                "team_score": f"{ball_event.score_runs}/{ball_event.score_wickets}",
                "overs": ball_event.score_overs,
            }
            prompt = (
                "You are a live Cricbuzz cricket commentator. Write ONE crisp commentary sentence (max 24 words) "
                "formatted as '<Bowler> to <Batter>, <outcome>, <short description>'.\n"
                "STRICT RULES:\n"
                "1. Use ONLY the facts in the JSON below.\n"
                "2. Do NOT invent player statistics, pitch conditions, crowd reactions not implied, or past balls.\n"
                "3. Return ONLY the single commentary line without quotes.\n\n"
                f"Ball JSON: {json.dumps(ball_facts)}"
            )

            settings = get_settings()
            new_text = ball_event.commentary
            new_status = "fallback"
            model_name: Optional[str] = None

            try:
                generated = await self._generate_text(prompt, timeout_seconds=4.5, temperature=0.4)
                if generated:
                    one_line = " ".join(generated.splitlines()).strip().strip('"')
                    if one_line:
                        new_text = one_line[:320]
                        new_status = "generated"
                        model_name = settings.gemini_model
            except Exception as exc:
                logger.debug("AI ball commentary fallback for match=%s seq=%s: %s", match_id, ball_event.seq, exc)
                new_status = "fallback"

            try:
                with self.db_session_factory() as db:
                    row = db.scalar(
                        select(AICommentary).where(
                            AICommentary.match_id == match_id,
                            AICommentary.ball_seq == ball_event.seq,
                        )
                    )
                    if row:
                        row.text = new_text
                        row.status = new_status
                        row.model_name = model_name
                        db.commit()
            except Exception as exc:
                logger.warning("Failed persisting commentary for seq=%s: %s", ball_event.seq, exc)

            if on_ready:
                try:
                    await on_ready(match_id, ball_event.seq, new_text, new_status)
                except Exception as exc:
                    logger.debug("Commentary callback failed: %s", exc)

    def schedule_ball_commentary(
        self,
        match_id: str,
        ball_event: BallEvent,
        on_ready: Optional[Callable[[str, int, str, str], Any]] = None,
    ) -> None:
        task = asyncio.create_task(self.generate_ball_commentary(match_id, ball_event, on_ready=on_ready))
        self._tasks.add(task)
        task.add_done_callback(self._tasks.discard)

    def build_grounded_match_facts(self, db: Session, match_id: str) -> Optional[Dict[str, Any]]:
        """Query and compute exact match facts deterministically from PostgreSQL/SQLite."""
        match = db.get(Match, match_id)
        if not match:
            return None

        team1 = db.get(Team, match.team1_id)
        team2 = db.get(Team, match.team2_id)
        teams_map = {t.id: t for t in (team1, team2) if t}

        innings_rows = list(
            db.scalars(
                select(Innings)
                .where(Innings.match_id == match.id, Innings.cycle_number == match.current_cycle)
                .order_by(Innings.innings_number.asc())
            )
        )
        cycle_balls = list(
            db.scalars(
                select(Ball)
                .where(Ball.match_id == match.id, Ball.cycle_number == match.current_cycle)
                .order_by(Ball.seq.asc())
            )
        )

        innings_facts = []
        all_batters = []
        all_bowlers = []

        for inn in innings_rows:
            batting_card, bowling_card = compute_batting_and_bowling_cards(db, match, inn)
            bat_team = teams_map.get(inn.batting_team_id)
            bowl_team = teams_map.get(inn.bowling_team_id)
            innings_facts.append(
                {
                    "innings_number": inn.innings_number,
                    "batting_team": bat_team.name if bat_team else "Team 1",
                    "batting_short": bat_team.short_name if bat_team else "T1",
                    "bowling_team": bowl_team.name if bowl_team else "Team 2",
                    "runs": inn.runs,
                    "wickets": inn.wickets,
                    "overs": format_overs(inn.legal_balls),
                    "legal_balls": inn.legal_balls,
                    "run_rate": compute_run_rate(inn.runs, inn.legal_balls),
                    "extras": inn.extras,
                    "target_runs": inn.target_runs,
                    "is_completed": inn.is_completed,
                    "batting_card": [b.model_dump() for b in batting_card],
                    "bowling_card": [bw.model_dump() for bw in bowling_card],
                }
            )
            for b in batting_card:
                all_batters.append({"innings": inn.innings_number, "team": bat_team.short_name if bat_team else "", **b.model_dump()})
            for bw in bowling_card:
                all_bowlers.append({"innings": inn.innings_number, "team": bowl_team.short_name if bowl_team else "", **bw.model_dump()})

        top_scorer = max(all_batters, key=lambda x: (x["runs"], -x["balls"]), default=None) if cycle_balls else None
        top_bowler = max(all_bowlers, key=lambda x: (x["wickets"], -x["runs_conceded"]), default=None) if cycle_balls else None

        fours = sum(1 for b in cycle_balls if b.runs_batter == 4)
        sixes = sum(1 for b in cycle_balls if b.runs_batter == 6)
        wides = sum(1 for b in cycle_balls if b.extra_type == "wide")
        noballs = sum(1 for b in cycle_balls if b.extra_type == "noball")

        return {
            "match_id": match.id,
            "title": match.title,
            "status": match.status,
            "is_simulated": match.is_simulated,
            "cycle_number": match.current_cycle,
            "current_innings": match.current_innings,
            "max_overs": match.max_overs,
            "venue": match.venue,
            "result_text": match.result_text,
            "total_deliveries_in_cycle": len(cycle_balls),
            "boundaries": {"fours": fours, "sixes": sixes},
            "extras_breakdown": {"wides": wides, "noballs": noballs},
            "top_scorer": top_scorer,
            "top_wicket_taker": top_bowler,
            "innings": innings_facts,
            "recent_balls": [
                {
                    "seq": b.seq,
                    "innings": b.innings_number,
                    "over": b.over_number,
                    "ball": b.ball_in_over,
                    "batter": b.batter_name,
                    "bowler": b.bowler_name,
                    "total_runs": b.total_runs,
                    "extra_type": b.extra_type,
                    "is_wicket": b.is_wicket,
                    "score": f"{b.score_runs}/{b.score_wickets} ({b.score_overs})",
                }
                for b in cycle_balls[-8:]
            ],
        }

    @staticmethod
    def _deterministic_grounded_answer(facts: Dict[str, Any], question: str) -> str:
        """Fallback deterministic DB-grounded answering when Gemini is unavailable."""
        q = question.lower()
        innings_list = facts.get("innings", [])
        current = next(
            (i for i in innings_list if i["innings_number"] == facts["current_innings"]),
            innings_list[-1] if innings_list else None,
        )

        # Out-of-scope check for unavailable external info
        out_of_scope_terms = (
            "weather", "temperature", "rain", "pitch report", "toss", "ticket",
            "world cup", "ipl", "kohli", "dhoni", "rohit", "sachin", "tomorrow", "predict who will win",
            "captain", "umpire", "coach", "salary",
        )
        if any(term in q for term in out_of_scope_terms):
            return (
                "That information is not available in the stored match data. "
                "I can only answer questions about the recorded score, overs, run rate, batters, bowlers, extras, and balls in this match."
            )

        if facts["total_deliveries_in_cycle"] == 0 or current is None:
            return (
                f"No deliveries have been bowled yet in cycle {facts['cycle_number']} of {facts['title']}, "
                "so player and ball statistics are currently unavailable."
            )

        if any(k in q for k in ("top scorer", "highest run", "most runs", "leading scorer", "best batter")):
            ts = facts.get("top_scorer")
            if not ts:
                return "Top scorer data is not available yet."
            return (
                f"The top scorer is {ts['player_name']} ({ts['team']}) with {ts['runs']} run(s) "
                f"off {ts['balls']} ball(s) (4s: {ts['fours']}, 6s: {ts['sixes']}, SR: {ts['strike_rate']})."
            )

        if any(k in q for k in ("top bowler", "most wicket", "highest wicket", "best bowler", "wicket taker")):
            tb = facts.get("top_wicket_taker")
            if not tb:
                return "Bowling figures are not available yet."
            return (
                f"The leading wicket-taker is {tb['player_name']} ({tb['team']}) with "
                f"{tb['wickets']} wicket(s) for {tb['runs_conceded']} run(s) in {tb['overs']} overs (Econ: {tb['economy']})."
            )

        if any(k in q for k in ("score", "wickets", "overs", "run rate", "crr", "target", "status", "summary")):
            parts = [
                f"{inn['batting_short']} is {inn['runs']}/{inn['wickets']} in {inn['overs']} overs (RR: {inn['run_rate']}, Extras: {inn['extras']})"
                + (f", chasing {inn['target_runs']}" if inn.get("target_runs") else "")
                for inn in innings_list
            ]
            summary = "; ".join(parts)
            if facts.get("result_text"):
                summary += f". Result: {facts['result_text']}."
            return summary

        if any(k in q for k in ("four", "six", "boundar", "extra", "wide", "no-ball", "noball")):
            b = facts["boundaries"]
            ex = facts["extras_breakdown"]
            return (
                f"Recorded totals in this match cycle: {b['fours']} four(s), {b['sixes']} six(es), "
                f"{ex['wides']} wide(s), and {ex['noballs']} no-ball(s)."
            )

        return (
            "That specific detail is not available in the stored match records. "
            f"Current score: {current['batting_short']} {current['runs']}/{current['wickets']} in {current['overs']} overs (RR {current['run_rate']})."
        )

    async def answer_match_question(self, db: Session, match_id: str, question: str) -> Dict[str, Optional[str]]:
        facts = self.build_grounded_match_facts(db, match_id)
        if facts is None:
            raise ValueError(f"Match '{match_id}' not found")

        settings = get_settings()
        if not settings.gemini_api_key.strip():
            return {
                "answer": self._deterministic_grounded_answer(facts, question),
                "grounded_source": "database_deterministic",
                "model": None,
            }

        prompt = (
            "You are the Krikbuzz Live 'Ask the Match' AI analyst.\n"
            "Answer the fan's question using ONLY the verified match facts JSON below.\n"
            "STRICT GUARDRAILS:\n"
            "1. Never invent, estimate, or extrapolate any number, player, weather, toss, or external match record.\n"
            "2. If the JSON does not contain enough data to answer the question (or asks about real-world teams/events outside this match), "
            "explicitly refuse and state that the stored match data does not contain that information.\n"
            "3. Keep your answer concise (1-3 sentences) and factual.\n\n"
            f"Match Facts JSON:\n{json.dumps(facts)}\n\n"
            f"Fan Question: {json.dumps(question)}"
        )

        try:
            answer = await self._generate_text(prompt, timeout_seconds=8.0, temperature=0.1)
            if answer:
                return {
                    "answer": answer,
                    "grounded_source": "database+gemini",
                    "model": settings.gemini_model,
                }
        except Exception as exc:
            logger.warning("Gemini Ask Match fallback triggered: %s", exc)

        return {
            "answer": self._deterministic_grounded_answer(facts, question),
            "grounded_source": "database_deterministic_fallback",
            "model": None,
        }

    async def generate_innings_highlights(
        self,
        match_id: str,
        cycle_number: int,
        innings_number: int,
        on_ready: Optional[Callable[[str, int, str, str], Any]] = None,
    ) -> None:
        """G2: Generate a 3-highlight AI summary when an innings ends."""
        with self.db_session_factory() as db:
            facts = self.build_grounded_match_facts(db, match_id)
            if not facts:
                return
            inn_fact = next((i for i in facts["innings"] if i["innings_number"] == innings_number), None)
            if not inn_fact:
                return

            top_bat = max(inn_fact["batting_card"], key=lambda x: (x["runs"], -x["balls"]), default=None)
            top_bowl = max(inn_fact["bowling_card"], key=lambda x: (x["wickets"], -x["runs_conceded"]), default=None)
            fallback_lines = [
                f"• {inn_fact['batting_team']} posted {inn_fact['runs']}/{inn_fact['wickets']} in {inn_fact['overs']} overs (RR {inn_fact['run_rate']}).",
                (
                    f"• Top batter: {top_bat['player_name']} scored {top_bat['runs']} off {top_bat['balls']} balls."
                    if top_bat
                    else "• Batting summary recorded."
                ),
                (
                    f"• Top bowler: {top_bowl['player_name']} took {top_bowl['wickets']}/{top_bowl['runs_conceded']} in {top_bowl['overs']} overs."
                    if top_bowl
                    else "• Bowling summary recorded."
                ),
            ]
            summary_text = "\n".join(fallback_lines)
            summary_status = "fallback"

        settings = get_settings()
        if settings.gemini_api_key.strip():
            prompt = (
                "Write exactly 3 concise bullet highlights (each starting with '• ') summarizing this completed cricket innings.\n"
                "Use ONLY the JSON numbers and player names provided. Never invent anything.\n\n"
                f"Innings JSON: {json.dumps(inn_fact)}"
            )
            try:
                ai_text = await self._generate_text(prompt, timeout_seconds=7.0, temperature=0.3)
                if ai_text:
                    summary_text = ai_text
                    summary_status = "generated"
            except Exception as exc:
                logger.debug("Innings summary fallback for match=%s inn=%s: %s", match_id, innings_number, exc)

        with self.db_session_factory() as db:
            row = db.scalar(
                select(Innings).where(
                    Innings.match_id == match_id,
                    Innings.cycle_number == cycle_number,
                    Innings.innings_number == innings_number,
                )
            )
            if row:
                row.ai_summary = summary_text
                row.ai_summary_status = summary_status
                db.commit()

        if on_ready:
            try:
                await on_ready(match_id, innings_number, summary_text, summary_status)
            except Exception as exc:
                logger.debug("Innings summary callback error: %s", exc)

    def schedule_innings_highlights(
        self,
        match_id: str,
        cycle_number: int,
        innings_number: int,
        on_ready: Optional[Callable[[str, int, str, str], Any]] = None,
    ) -> None:
        task = asyncio.create_task(
            self.generate_innings_highlights(match_id, cycle_number, innings_number, on_ready=on_ready)
        )
        self._tasks.add(task)
        task.add_done_callback(self._tasks.discard)

    async def drain_tasks(self) -> None:
        pending = list(self._tasks)
        if pending:
            await asyncio.gather(*pending, return_exceptions=True)


ai_service = AIService()
