import random
from dataclasses import dataclass
from datetime import timezone
from typing import Dict, List, Optional, Tuple
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.logging import logger
from app.models import AICommentary, Ball, Innings, Match, Player, Team
from app.services.prediction_service import score_completed_over
from app.schemas.cricket import (
    BallEvent,
    BatterStat,
    BowlerStat,
    ExtrasDetail,
    FallOfWicketItem,
    InningsSummary,
    KeyStatsSummary,
    MatchDetailResponse,
    MatchSummary,
    OverSummaryItem,
    TeamSummary,
)


def format_overs(legal_balls: int) -> str:
    """Convert legal balls into standard cricket over notation (e.g., 8 -> '1.2')."""
    return f"{legal_balls // 6}.{legal_balls % 6}"


def compute_run_rate(runs: int, legal_balls: int) -> float:
    """Compute current run rate using legal balls only."""
    if legal_balls <= 0:
        return 0.0
    return round((runs * 6.0) / legal_balls, 2)


def get_over_number_for_next_ball(legal_balls_before: int) -> int:
    """Return 1-based over number for the upcoming delivery."""
    return (legal_balls_before // 6) + 1


def build_fallback_commentary(
    batter_name: str,
    bowler_name: str,
    runs_batter: int,
    extra_type: Optional[str],
    extra_runs: int,
    is_wicket: bool,
    wicket_type: Optional[str],
    over_number: int,
    ball_in_over: int,
) -> str:
    """Deterministic Cricbuzz-style fallback commentary strictly derived from ball data."""
    if is_wicket:
        wtype = (wicket_type or "out").replace("_", " ")
        return f"{bowler_name} to {batter_name}, OUT! {batter_name} is dismissed ({wtype})."
    if extra_type == "wide":
        return f"{bowler_name} to {batter_name}, wide, {extra_runs} extra run(s) added."
    if extra_type == "noball":
        if runs_batter > 0:
            return f"{bowler_name} to {batter_name}, NO BALL, {runs_batter} run(s) plus 1 extra."
        return f"{bowler_name} to {batter_name}, NO BALL, 1 extra run to the batting side."
    if extra_type in ("bye", "legbye"):
        base = "leg bye" if extra_type == "legbye" else "bye"
        label = base if extra_runs == 1 else f"{base}s"
        return f"{bowler_name} to {batter_name}, {extra_runs} {label}."
    if runs_batter == 6:
        return f"{bowler_name} to {batter_name}, SIX! Launched cleanly over the ropes."
    if runs_batter == 4:
        return f"{bowler_name} to {batter_name}, FOUR! Timed away to the boundary."
    if runs_batter == 0:
        return f"{bowler_name} to {batter_name}, no run, keeps it tight."
    unit = "run" if runs_batter == 1 else "runs"
    return f"{bowler_name} to {batter_name}, {runs_batter} {unit}."


@dataclass
class DeliveryOutcome:
    runs_batter: int = 0
    extra_type: Optional[str] = None
    extra_runs: int = 0
    is_wicket: bool = False
    wicket_type: Optional[str] = None


def generate_realistic_delivery(rng: Optional[random.Random] = None) -> DeliveryOutcome:
    """Sample a realistic T20/T5 cricket delivery outcome."""
    gen = rng or random
    roll = gen.random()
    if roll < 0.055:
        return DeliveryOutcome(
            runs_batter=0,
            is_wicket=True,
            wicket_type=gen.choice(["caught", "bowled", "lbw", "stumped", "run_out"]),
        )
    if roll < 0.115:
        return DeliveryOutcome(runs_batter=0, extra_type="wide", extra_runs=1)
    if roll < 0.145:
        nb_runs = gen.choices([0, 1, 4, 6], weights=[50, 25, 18, 7], k=1)[0]
        return DeliveryOutcome(runs_batter=nb_runs, extra_type="noball", extra_runs=1)
    if roll < 0.175:
        return DeliveryOutcome(
            runs_batter=0,
            extra_type=gen.choice(["bye", "legbye"]),
            extra_runs=gen.choice([1, 2]),
        )
    runs = gen.choices([0, 1, 2, 3, 4, 6], weights=[34, 33, 12, 3, 12, 6], k=1)[0]
    return DeliveryOutcome(runs_batter=runs)


def _bowler_rotation_indices() -> List[int]:
    # Indices 6..10 in 11-player lineup (all-rounders and frontline bowlers)
    return [7, 8, 9, 10, 6]


def _ensure_next_cycle(db: Session, match: Match) -> Innings:
    """Start a fresh match cycle while keeping match.next_seq strictly increasing."""
    match.current_cycle += 1
    match.current_innings = 1
    match.status = "live"
    match.result_text = None
    innings = Innings(
        match_id=match.id,
        cycle_number=match.current_cycle,
        innings_number=1,
        batting_team_id=match.team1_id,
        bowling_team_id=match.team2_id,
        bowler_index=7,
    )
    db.add(innings)
    db.flush()
    return innings


def _get_team_roster(db: Session, team_id: str) -> List[Player]:
    return list(
        db.scalars(
            select(Player).where(Player.team_id == team_id).order_by(Player.batting_order.asc())
        )
    )


def ball_to_schema(ball: Ball, commentary: Optional[AICommentary] = None) -> BallEvent:
    fallback = build_fallback_commentary(
        batter_name=ball.batter_name,
        bowler_name=ball.bowler_name,
        runs_batter=ball.runs_batter,
        extra_type=ball.extra_type,
        extra_runs=ball.extra_runs,
        is_wicket=ball.is_wicket,
        wicket_type=ball.wicket_type,
        over_number=ball.over_number,
        ball_in_over=ball.ball_in_over,
    )
    return BallEvent(
        id=ball.id,
        match_id=ball.match_id,
        cycle_number=ball.cycle_number,
        seq=ball.seq,
        innings_number=ball.innings_number,
        over_number=ball.over_number,
        ball_in_over=ball.ball_in_over,
        batter_name=ball.batter_name,
        non_striker_name=ball.non_striker_name,
        bowler_name=ball.bowler_name,
        runs_batter=ball.runs_batter,
        extra_type=ball.extra_type,
        extra_runs=ball.extra_runs,
        total_runs=ball.total_runs,
        runs=ball.total_runs,
        is_legal=ball.is_legal,
        is_wicket=ball.is_wicket,
        wicket_type=ball.wicket_type,
        dismissed_player_name=ball.dismissed_player_name,
        score_runs=ball.score_runs,
        score_wickets=ball.score_wickets,
        score_legal_balls=ball.score_legal_balls,
        score_overs=ball.score_overs,
        score_run_rate=ball.score_run_rate,
        commentary=commentary.text if commentary else fallback,
        commentary_status=commentary.status if commentary else "pending",
        created_at=(
            ball.created_at
            if ball.created_at.tzinfo is not None
            else ball.created_at.replace(tzinfo=timezone.utc)
        ),
    )


@dataclass
class DeliveryResult:
    ball_event: BallEvent
    completed_over: Optional[Tuple[int, int, int]]  # (cycle_number, innings_number, over_number)
    completed_innings: Optional[Tuple[int, int]]  # (cycle_number, innings_number)


def apply_delivery(
    db: Session,
    match_id: str,
    outcome: Optional[DeliveryOutcome] = None,
) -> DeliveryResult:
    """
    Persist one cricket delivery atomically inside the active transaction,
    advancing score, overs, strike rotation, wickets, and innings/cycle transitions.
    """
    use_row_lock = bool(db.bind and db.bind.dialect.name != "sqlite")
    match = (
        db.scalar(select(Match).where(Match.id == match_id).with_for_update())
        if use_row_lock
        else db.get(Match, match_id)
    )
    if not match:
        raise ValueError(f"Match '{match_id}' not found")

    if match.status == "completed":
        innings = _ensure_next_cycle(db, match)
    else:
        innings = db.scalar(
            select(Innings).where(
                Innings.match_id == match.id,
                Innings.cycle_number == match.current_cycle,
                Innings.innings_number == match.current_innings,
            )
        )
        if not innings or innings.is_completed:
            if match.current_innings == 1:
                match.current_innings = 2
                innings = Innings(
                    match_id=match.id,
                    cycle_number=match.current_cycle,
                    innings_number=2,
                    batting_team_id=match.team2_id,
                    bowling_team_id=match.team1_id,
                    target_runs=(innings.runs + 1) if innings else 1,
                    bowler_index=7,
                )
                db.add(innings)
                db.flush()
            else:
                innings = _ensure_next_cycle(db, match)

    delivery = outcome or generate_realistic_delivery()
    batting_roster = _get_team_roster(db, innings.batting_team_id)
    bowling_roster = _get_team_roster(db, innings.bowling_team_id)

    striker = batting_roster[innings.striker_index % len(batting_roster)]
    non_striker = batting_roster[innings.non_striker_index % len(batting_roster)]
    bowler = bowling_roster[innings.bowler_index % len(bowling_roster)]

    # Normalize extras/legal delivery rules
    extra_type = delivery.extra_type
    is_legal = extra_type not in ("wide", "noball")
    runs_batter = 0 if extra_type in ("wide", "bye", "legbye") else delivery.runs_batter

    if extra_type == "wide":
        extra_runs = max(1, delivery.extra_runs or 1)
    elif extra_type == "noball":
        extra_runs = 1
    elif extra_type in ("bye", "legbye"):
        extra_runs = max(1, delivery.extra_runs or 1)
    else:
        extra_runs = 0

    total_runs = runs_batter + extra_runs
    over_number = get_over_number_for_next_ball(innings.legal_balls)
    legal_ball_in_over = (innings.legal_balls % 6) + 1

    # Update innings counters
    innings.runs += total_runs
    innings.extras += extra_runs
    if is_legal:
        innings.legal_balls += 1

    dismissed_name = None
    wicket_type = None
    if delivery.is_wicket:
        innings.wickets += 1
        dismissed_name = striker.name
        wicket_type = delivery.wicket_type or "caught"

    score_overs = format_overs(innings.legal_balls)
    score_run_rate = compute_run_rate(innings.runs, innings.legal_balls)

    # Strictly increasing sequence number per match
    seq = match.next_seq
    match.next_seq += 1

    ball = Ball(
        match_id=match.id,
        cycle_number=match.current_cycle,
        seq=seq,
        innings_number=innings.innings_number,
        over_number=over_number,
        ball_in_over=legal_ball_in_over,
        batter_id=striker.id,
        batter_name=striker.name,
        non_striker_id=non_striker.id,
        non_striker_name=non_striker.name,
        bowler_id=bowler.id,
        bowler_name=bowler.name,
        runs_batter=runs_batter,
        extra_type=extra_type,
        extra_runs=extra_runs,
        total_runs=total_runs,
        is_legal=is_legal,
        is_wicket=delivery.is_wicket,
        wicket_type=wicket_type,
        dismissed_player_name=dismissed_name,
        score_runs=innings.runs,
        score_wickets=innings.wickets,
        score_legal_balls=innings.legal_balls,
        score_overs=score_overs,
        score_run_rate=score_run_rate,
    )
    db.add(ball)

    # Placeholder commentary (honest 'pending' status; AI worker fills asynchronously)
    pending_text = build_fallback_commentary(
        batter_name=striker.name,
        bowler_name=bowler.name,
        runs_batter=runs_batter,
        extra_type=extra_type,
        extra_runs=extra_runs,
        is_wicket=delivery.is_wicket,
        wicket_type=wicket_type,
        over_number=over_number,
        ball_in_over=legal_ball_in_over,
    )
    commentary = AICommentary(
        match_id=match.id,
        ball_seq=seq,
        text=pending_text,
        status="pending",
    )
    db.add(commentary)

    # Advance batting lineup on wicket
    if delivery.is_wicket and innings.wickets < 10 and innings.next_batter_index < len(batting_roster):
        innings.striker_index = innings.next_batter_index
        innings.next_batter_index += 1

    # Strike rotation on odd runs (exclude automatic +1 penalty of wide/noball)
    running_runs = runs_batter + (extra_runs if extra_type in ("bye", "legbye") else max(0, extra_runs - 1) if extra_type == "wide" else 0)
    if running_runs % 2 == 1:
        innings.striker_index, innings.non_striker_index = (
            innings.non_striker_index,
            innings.striker_index,
        )

    completed_over: Optional[Tuple[int, int, int]] = None
    completed_innings: Optional[Tuple[int, int]] = None

    over_just_ended = is_legal and (innings.legal_balls % 6 == 0)
    if over_just_ended:
        completed_over = (match.current_cycle, innings.innings_number, over_number)
        # End-of-over strike change and bowler rotation
        innings.striker_index, innings.non_striker_index = (
            innings.non_striker_index,
            innings.striker_index,
        )
        rot = _bowler_rotation_indices()
        next_pos = (over_number) % len(rot)
        innings.bowler_index = rot[next_pos]

    max_legal_balls = match.max_overs * 6
    target_chased = (
        innings.innings_number == 2
        and innings.target_runs is not None
        and innings.runs >= innings.target_runs
    )
    innings_finished = (
        innings.wickets >= 10
        or innings.legal_balls >= max_legal_balls
        or target_chased
    )

    if innings_finished:
        innings.is_completed = True
        completed_innings = (match.current_cycle, innings.innings_number)
        # If innings ends mid-over, still score predictions for that started over
        if completed_over is None:
            completed_over = (match.current_cycle, innings.innings_number, over_number)

        if innings.innings_number == 1:
            match.current_innings = 2
            second_innings = Innings(
                match_id=match.id,
                cycle_number=match.current_cycle,
                innings_number=2,
                batting_team_id=match.team2_id,
                bowling_team_id=match.team1_id,
                target_runs=innings.runs + 1,
                bowler_index=7,
            )
            db.add(second_innings)
        else:
            match.status = "completed"
            team1 = db.get(Team, match.team1_id)
            team2 = db.get(Team, match.team2_id)
            t1_name = team1.short_name if team1 else "Team 1"
            t2_name = team2.short_name if team2 else "Team 2"
            target = innings.target_runs or 1
            if innings.runs >= target:
                match.result_text = f"{t2_name} won by {10 - innings.wickets} wicket(s)"
            elif innings.runs == target - 1:
                match.result_text = "Match Tied!"
            else:
                margin = (target - 1) - innings.runs
                match.result_text = f"{t1_name} won by {margin} run(s)"
            logger.info("Match %s cycle %s completed: %s", match.id, match.current_cycle, match.result_text)

    if completed_over is not None:
        db.flush()
        score_completed_over(
            db,
            match_id=match.id,
            cycle_number=completed_over[0],
            innings_number=completed_over[1],
            over_number=completed_over[2],
        )

    db.commit()
    db.refresh(ball)
    db.refresh(commentary)

    return DeliveryResult(
        ball_event=ball_to_schema(ball, commentary),
        completed_over=completed_over,
        completed_innings=completed_innings,
    )


def reset_match_cycle(db: Session, match_id: str) -> Match:
    """Admin helper: start a fresh cycle cleanly while preserving monotonic seq."""
    use_row_lock = bool(db.bind and db.bind.dialect.name != "sqlite")
    match = (
        db.scalar(select(Match).where(Match.id == match_id).with_for_update())
        if use_row_lock
        else db.get(Match, match_id)
    )
    if not match:
        raise ValueError(f"Match '{match_id}' not found")
    _ensure_next_cycle(db, match)
    db.commit()
    db.refresh(match)
    return match


def compute_batting_and_bowling_cards(
    db: Session,
    match: Match,
    innings: Optional[Innings],
) -> Tuple[List[BatterStat], List[BowlerStat]]:
    """Aggregate batting and bowling scorecards directly from stored balls."""
    if not innings:
        return [], []

    balls = list(
        db.scalars(
            select(Ball)
            .where(
                Ball.match_id == match.id,
                Ball.cycle_number == match.current_cycle,
                Ball.innings_number == innings.innings_number,
            )
            .order_by(Ball.seq.asc())
        )
    )

    batting_roster = _get_team_roster(db, innings.batting_team_id)
    bowling_roster = _get_team_roster(db, innings.bowling_team_id)
    striker_name = batting_roster[innings.striker_index % len(batting_roster)].name if batting_roster else ""
    non_striker_name = batting_roster[innings.non_striker_index % len(batting_roster)].name if batting_roster else ""
    current_bowler_name = bowling_roster[innings.bowler_index % len(bowling_roster)].name if bowling_roster else ""

    batters: Dict[str, dict] = {}
    bowlers: Dict[str, dict] = {}

    for b in balls:
        if b.batter_name not in batters:
            batters[b.batter_name] = {
                "runs": 0,
                "balls": 0,
                "fours": 0,
                "sixes": 0,
                "is_out": False,
                "dismissal": None,
            }
        if b.non_striker_name not in batters:
            batters[b.non_striker_name] = {
                "runs": 0,
                "balls": 0,
                "fours": 0,
                "sixes": 0,
                "is_out": False,
                "dismissal": None,
            }
        bat = batters[b.batter_name]
        bat["runs"] += b.runs_batter
        if b.extra_type != "wide":
            bat["balls"] += 1
        if b.runs_batter == 4:
            bat["fours"] += 1
        elif b.runs_batter == 6:
            bat["sixes"] += 1
        if b.is_wicket and b.dismissed_player_name:
            target = batters.setdefault(
                b.dismissed_player_name,
                {"runs": 0, "balls": 0, "fours": 0, "sixes": 0, "is_out": False, "dismissal": None},
            )
            target["is_out"] = True
            target["dismissal"] = f"{b.wicket_type or 'out'} b {b.bowler_name}"

        if b.bowler_name not in bowlers:
            bowlers[b.bowler_name] = {
                "legal_balls": 0,
                "runs_conceded": 0,
                "wickets": 0,
                "noballs": 0,
                "wides": 0,
                "overs_map": {},
            }
        bowl = bowlers[b.bowler_name]
        over_entry = bowl["overs_map"].setdefault(b.over_number, {"legal": 0, "conceded": 0})
        if b.is_legal:
            bowl["legal_balls"] += 1
            over_entry["legal"] += 1
        if b.extra_type == "noball":
            bowl["noballs"] += 1
        elif b.extra_type == "wide":
            bowl["wides"] += 1
        if b.extra_type not in ("bye", "legbye"):
            bowl["runs_conceded"] += b.total_runs
            over_entry["conceded"] += b.total_runs
        if b.is_wicket and b.wicket_type != "run_out":
            bowl["wickets"] += 1

    # Ensure current crease batters appear even before facing a ball
    for crease_name in (striker_name, non_striker_name):
        if crease_name and crease_name not in batters and not innings.is_completed:
            batters[crease_name] = {
                "runs": 0,
                "balls": 0,
                "fours": 0,
                "sixes": 0,
                "is_out": False,
                "dismissal": None,
            }

    batting_card = [
        BatterStat(
            player_name=name,
            runs=stat["runs"],
            balls=stat["balls"],
            fours=stat["fours"],
            sixes=stat["sixes"],
            strike_rate=round((stat["runs"] * 100.0) / stat["balls"], 1) if stat["balls"] > 0 else 0.0,
            is_out=stat["is_out"],
            dismissal=stat["dismissal"],
            is_striker=(not innings.is_completed and not stat["is_out"] and name == striker_name),
            is_non_striker=(not innings.is_completed and not stat["is_out"] and name == non_striker_name),
        )
        for name, stat in batters.items()
    ]

    bowling_card = [
        BowlerStat(
            player_name=name,
            overs=format_overs(stat["legal_balls"]),
            legal_balls=stat["legal_balls"],
            maidens=sum(
                1 for ov in stat["overs_map"].values() if ov["legal"] == 6 and ov["conceded"] == 0
            ),
            runs_conceded=stat["runs_conceded"],
            wickets=stat["wickets"],
            noballs=stat["noballs"],
            wides=stat["wides"],
            economy=compute_run_rate(stat["runs_conceded"], stat["legal_balls"]),
            is_current=(not innings.is_completed and name == current_bowler_name),
        )
        for name, stat in bowlers.items()
    ]
    return batting_card, bowling_card


def build_match_summary(db: Session, match: Match) -> MatchSummary:
    team1 = db.get(Team, match.team1_id)
    team2 = db.get(Team, match.team2_id)
    teams_map = {t.id: t for t in (team1, team2) if t is not None}

    innings_rows = list(
        db.scalars(
            select(Innings)
            .where(Innings.match_id == match.id, Innings.cycle_number == match.current_cycle)
            .order_by(Innings.innings_number.asc())
        )
    )
    innings_list = [
        InningsSummary(
            innings_number=inn.innings_number,
            batting_team_id=inn.batting_team_id,
            batting_team_short=teams_map[inn.batting_team_id].short_name if inn.batting_team_id in teams_map else "T1",
            bowling_team_id=inn.bowling_team_id,
            bowling_team_short=teams_map[inn.bowling_team_id].short_name if inn.bowling_team_id in teams_map else "T2",
            runs=inn.runs,
            wickets=inn.wickets,
            legal_balls=inn.legal_balls,
            overs=format_overs(inn.legal_balls),
            run_rate=compute_run_rate(inn.runs, inn.legal_balls),
            extras=inn.extras,
            target_runs=inn.target_runs,
            is_completed=inn.is_completed,
            ai_summary=inn.ai_summary,
            ai_summary_status=inn.ai_summary_status,
        )
        for inn in innings_rows
    ]

    active_innings = next(
        (inn for inn in innings_rows if inn.innings_number == match.current_innings),
        innings_rows[-1] if innings_rows else None,
    )
    current_over = get_over_number_for_next_ball(active_innings.legal_balls) if active_innings else 1
    current_over = min(current_over, match.max_overs)

    # Determine next over open for prediction (must not have started yet)
    has_ball_in_current_over = False
    if active_innings:
        existing_ball = db.scalar(
            select(Ball.id).where(
                Ball.match_id == match.id,
                Ball.cycle_number == match.current_cycle,
                Ball.innings_number == active_innings.innings_number,
                Ball.over_number == current_over,
            )
        )
        has_ball_in_current_over = existing_ball is not None

    if match.status == "completed" or (active_innings and active_innings.is_completed):
        next_predictable_over = None
    elif not has_ball_in_current_over:
        next_predictable_over = current_over
    elif current_over < match.max_overs:
        next_predictable_over = current_over + 1
    else:
        next_predictable_over = None

    return MatchSummary(
        id=match.id,
        title=match.title,
        format=match.format,
        max_overs=match.max_overs,
        status=match.status,
        is_simulated=match.is_simulated,
        current_cycle=match.current_cycle,
        current_innings=match.current_innings,
        next_seq=match.next_seq,
        latest_seq=max(0, match.next_seq - 1),
        venue=match.venue,
        simulator_running=match.simulator_running,
        result_text=match.result_text,
        team1=TeamSummary.model_validate(team1),
        team2=TeamSummary.model_validate(team2),
        innings=innings_list,
        current_over=current_over,
        next_predictable_over=next_predictable_over,
    )


def _ball_short_token(b: Ball) -> str:
    if b.is_wicket:
        return "W"
    if b.extra_type == "wide":
        return f"{b.total_runs}Wd"
    if b.extra_type == "noball":
        return f"{b.total_runs}Nb"
    if b.extra_type == "bye":
        return f"{b.total_runs}B"
    if b.extra_type == "legbye":
        return f"{b.total_runs}Lb"
    return str(b.runs_batter)


def compute_cricbuzz_innings_extras(
    db: Session,
    match: Match,
    innings: Optional[Innings],
    batting_card: List[BatterStat],
) -> tuple[ExtrasDetail, List[FallOfWicketItem], List[str], KeyStatsSummary, List[OverSummaryItem]]:
    """Compute extras breakdown, Fall of Wickets, Yet to Bat, Key Stats, and Over Summaries."""
    if not innings:
        return ExtrasDetail(), [], [], KeyStatsSummary(), []

    innings_balls = list(
        db.scalars(
            select(Ball)
            .where(
                Ball.match_id == match.id,
                Ball.cycle_number == match.current_cycle,
                Ball.innings_number == innings.innings_number,
            )
            .order_by(Ball.seq.asc())
        )
    )

    extras = ExtrasDetail(
        total=innings.extras,
        wides=sum(b.extra_runs for b in innings_balls if b.extra_type == "wide"),
        noballs=sum(b.extra_runs for b in innings_balls if b.extra_type == "noball"),
        byes=sum(b.extra_runs for b in innings_balls if b.extra_type == "bye"),
        legbyes=sum(b.extra_runs for b in innings_balls if b.extra_type == "legbye"),
    )

    fow: List[FallOfWicketItem] = []
    partnership_runs = 0
    partnership_balls = 0
    over_groups: Dict[int, List[Ball]] = {}

    for b in innings_balls:
        over_groups.setdefault(b.over_number, []).append(b)
        if b.is_wicket:
            w_num = len(fow) + 1
            fow.append(
                FallOfWicketItem(
                    wicket_number=w_num,
                    score=f"{b.score_runs}-{b.score_wickets}",
                    over=b.score_overs,
                    batter_name=b.dismissed_player_name or b.batter_name,
                    dismissal=f"{(b.wicket_type or 'out').replace('_', ' ')} b {b.bowler_name}",
                )
            )
            partnership_runs = 0
            partnership_balls = 0
        else:
            partnership_runs += b.total_runs
            if b.extra_type != "wide":
                partnership_balls += 1

    over_summaries: List[OverSummaryItem] = []
    for ov_num in sorted(over_groups.keys()):
        ov_balls = over_groups[ov_num]
        legal_in_ov = sum(1 for b in ov_balls if b.is_legal)
        last_b = ov_balls[-1]
        over_summaries.append(
            OverSummaryItem(
                innings_number=innings.innings_number,
                over_number=ov_num,
                runs=sum(b.total_runs for b in ov_balls),
                wickets=sum(1 for b in ov_balls if b.is_wicket),
                score_after=f"{last_b.score_runs}-{last_b.score_wickets}",
                bowler_name=last_b.bowler_name,
                balls_tokens=[_ball_short_token(b) for b in ov_balls],
                is_completed=(legal_in_ov == 6 or innings.is_completed),
            )
        )

    completed_overs = [o for o in over_summaries if o.is_completed]
    last_completed = completed_overs[-1] if completed_overs else (over_summaries[-1] if over_summaries else None)

    key_stats = KeyStatsSummary(
        partnership_runs=partnership_runs,
        partnership_balls=partnership_balls,
        last_over_runs=last_completed.runs if last_completed else None,
        last_over_number=last_completed.over_number if last_completed else None,
    )

    batting_roster = _get_team_roster(db, innings.batting_team_id)
    batted_names = {b.player_name for b in batting_card}
    yet_to_bat = [p.name for p in batting_roster if p.name not in batted_names]

    return extras, fow, yet_to_bat, key_stats, over_summaries


def build_match_detail(db: Session, match: Match, recent_limit: int = 36) -> MatchDetailResponse:
    summary = build_match_summary(db, match)
    active_innings = db.scalar(
        select(Innings).where(
            Innings.match_id == match.id,
            Innings.cycle_number == match.current_cycle,
            Innings.innings_number == match.current_innings,
        )
    )
    batting_card, bowling_card = compute_batting_and_bowling_cards(db, match, active_innings)
    extras_detail, fow, yet_to_bat, key_stats, over_summaries = compute_cricbuzz_innings_extras(
        db, match, active_innings, batting_card
    )

    balls = list(
        db.scalars(
            select(Ball)
            .where(Ball.match_id == match.id, Ball.cycle_number == match.current_cycle)
            .order_by(Ball.seq.desc())
            .limit(recent_limit)
        )
    )
    balls.reverse()
    seqs = [b.seq for b in balls]
    commentary_map: Dict[int, AICommentary] = {}
    if seqs:
        for c in db.scalars(
            select(AICommentary).where(AICommentary.match_id == match.id, AICommentary.ball_seq.in_(seqs))
        ):
            commentary_map[c.ball_seq] = c

    return MatchDetailResponse(
        match=summary,
        batting_card=batting_card,
        bowling_card=bowling_card,
        recent_balls=[ball_to_schema(b, commentary_map.get(b.seq)) for b in balls],
        extras_detail=extras_detail,
        fall_of_wickets=fow,
        yet_to_bat=yet_to_bat,
        key_stats=key_stats,
        over_summaries=over_summaries,
    )
