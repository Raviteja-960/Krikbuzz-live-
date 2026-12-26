import asyncio
import json
from dataclasses import dataclass, field
from typing import Any, Dict, List, Set
from fastapi import WebSocket

from app.core.database import SessionLocal
from app.core.logging import logger
from app.models import Match
from app.schemas.cricket import BallEvent
from app.services.ai_service import ai_service
from app.services.cricket_engine import DeliveryResult, build_match_detail
from app.services.prediction_service import get_match_leaderboard


@dataclass(eq=False)
class ClientConnection:
    websocket: WebSocket
    match_id: str
    last_sent_seq: int
    replay_done: bool = False
    pending_balls: List[BallEvent] = field(default_factory=list)
    send_lock: asyncio.Lock = field(default_factory=asyncio.Lock)


class WebSocketHub:
    """
    Manages per-match WebSocket connections with race-free catch-up replay
    and low-latency concurrent fan-out.
    """

    def __init__(self) -> None:
        self._rooms: Dict[str, Set[ClientConnection]] = {}
        self.db_session_factory = SessionLocal

    def connection_count(self, match_id: str | None = None) -> int:
        if match_id is not None:
            return len(self._rooms.get(match_id, set()))
        return sum(len(clients) for clients in self._rooms.values())

    def register_pending_client(self, websocket: WebSocket, match_id: str, since_seq: int) -> ClientConnection:
        """
        Register client BEFORE querying historical balls from DB so any live ball
        emitted during the DB query is buffered instead of dropped or duplicated.
        """
        client = ClientConnection(websocket=websocket, match_id=match_id, last_sent_seq=since_seq)
        self._rooms.setdefault(match_id, set()).add(client)
        return client

    def unregister_client(self, client: ClientConnection) -> None:
        room = self._rooms.get(client.match_id)
        if room:
            room.discard(client)
            if not room:
                self._rooms.pop(client.match_id, None)

    @staticmethod
    def _serialize_ball(ball: BallEvent) -> str:
        return json.dumps(
            {
                "type": "ball",
                "matchId": ball.match_id,
                "seq": ball.seq,
                "ball": ball.model_dump(mode="json"),
            }
        )

    async def send_replay_and_go_live(
        self,
        client: ClientConnection,
        historical_balls: List[BallEvent],
    ) -> None:
        """Deliver missed DB balls in strict seq order, drain buffered live balls, then enable live mode."""
        async with client.send_lock:
            for ball in historical_balls:
                if ball.seq > client.last_sent_seq:
                    await client.websocket.send_text(self._serialize_ball(ball))
                    client.last_sent_seq = ball.seq

            # Drain any live balls buffered while DB replay/sends awaited
            while client.pending_balls:
                batch = sorted(client.pending_balls, key=lambda b: b.seq)
                client.pending_balls.clear()
                for ball in batch:
                    if ball.seq > client.last_sent_seq:
                        await client.websocket.send_text(self._serialize_ball(ball))
                        client.last_sent_seq = ball.seq

            # Set replay_done atomically with empty pending_balls (no await between check and set)
            client.replay_done = True

    async def _safe_send_text(self, client: ClientConnection, text: str) -> bool:
        try:
            async with client.send_lock:
                await asyncio.wait_for(client.websocket.send_text(text), timeout=2.0)
            return True
        except Exception:
            return False

    async def broadcast_ball(self, match_id: str, ball: BallEvent) -> None:
        clients = list(self._rooms.get(match_id, set()))
        if not clients:
            return

        payload_text = self._serialize_ball(ball)
        live_targets: List[ClientConnection] = []

        for client in clients:
            if not client.replay_done:
                client.pending_balls.append(ball)
            elif ball.seq > client.last_sent_seq:
                live_targets.append(client)

        if not live_targets:
            return

        async def _send_ball_to_client(c: ClientConnection) -> bool:
            try:
                async with c.send_lock:
                    if c.replay_done and ball.seq > c.last_sent_seq:
                        await asyncio.wait_for(c.websocket.send_text(payload_text), timeout=2.0)
                        c.last_sent_seq = ball.seq
                return True
            except Exception:
                return False

        results = await asyncio.gather(*(_send_ball_to_client(c) for c in live_targets), return_exceptions=True)
        for client, ok in zip(live_targets, results):
            if ok is not True:
                logger.debug("Removing disconnected WS client for match %s", match_id)
                self.unregister_client(client)

    async def broadcast_event(self, match_id: str, event: Dict[str, Any]) -> None:
        """Broadcast a non-ball JSON event (commentary, chat, leaderboard, innings_summary) to live clients."""
        clients = [c for c in self._rooms.get(match_id, set()) if c.replay_done]
        if not clients:
            return
        payload_text = json.dumps(event)
        results = await asyncio.gather(*(self._safe_send_text(c, payload_text) for c in clients), return_exceptions=True)
        for client, ok in zip(clients, results):
            if ok is not True:
                self.unregister_client(client)

    async def _on_commentary_ready(self, match_id: str, seq: int, text: str, status: str) -> None:
        await self.broadcast_event(
            match_id,
            {
                "type": "commentary",
                "matchId": match_id,
                "seq": seq,
                "commentary": text,
                "status": status,
            },
        )

    async def _on_innings_summary_ready(self, match_id: str, innings_number: int, summary: str, status: str) -> None:
        await self.broadcast_event(
            match_id,
            {
                "type": "innings_summary",
                "matchId": match_id,
                "innings_number": innings_number,
                "summary": summary,
                "status": status,
            },
        )

    def _load_scoreboard_and_leaderboard_sync(
        self, match_id: str, include_leaderboard: bool
    ) -> tuple[dict | None, list | None]:
        with self.db_session_factory() as db:
            match = db.get(Match, match_id)
            detail_payload = build_match_detail(db, match).model_dump(mode="json") if match else None
            lb_payload = (
                [row.model_dump(mode="json") for row in get_match_leaderboard(db, match_id)]
                if include_leaderboard
                else None
            )
            return detail_payload, lb_payload

    async def broadcast_scoreboard(self, match_id: str) -> None:
        if self.connection_count(match_id) == 0:
            return
        try:
            detail_payload, _ = await asyncio.to_thread(
                self._load_scoreboard_and_leaderboard_sync, match_id, False
            )
            if detail_payload is not None:
                await self.broadcast_event(
                    match_id,
                    {"type": "scoreboard", "matchId": match_id, "detail": detail_payload},
                )
        except Exception as exc:
            logger.warning("Failed to broadcast scoreboard update: %s", exc)

    async def on_delivery(self, match_id: str, result: DeliveryResult) -> None:
        await self.broadcast_ball(match_id, result.ball_event)

        # Schedule async AI commentary for the primary demo match or matches with active viewers
        if match_id == "demo" or self.connection_count(match_id) > 0:
            ai_service.schedule_ball_commentary(
                match_id,
                result.ball_event,
                on_ready=self._on_commentary_ready,
            )

        if result.completed_innings is not None:
            cycle_num, innings_num = result.completed_innings
            ai_service.schedule_innings_highlights(
                match_id,
                cycle_num,
                innings_num,
                on_ready=self._on_innings_summary_ready,
            )

        if self.connection_count(match_id) > 0:
            try:
                include_lb = result.completed_over is not None
                detail_payload, lb_payload = await asyncio.to_thread(
                    self._load_scoreboard_and_leaderboard_sync, match_id, include_lb
                )
                if detail_payload is not None:
                    await self.broadcast_event(
                        match_id,
                        {"type": "scoreboard", "matchId": match_id, "detail": detail_payload},
                    )
                if lb_payload is not None:
                    await self.broadcast_event(
                        match_id,
                        {"type": "leaderboard", "matchId": match_id, "leaderboard": lb_payload},
                    )
            except Exception as exc:
                logger.warning("Failed to broadcast post-ball state update: %s", exc)


ws_hub = WebSocketHub()
