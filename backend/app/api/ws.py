import asyncio
import json
from fastapi import APIRouter, Query, WebSocket, WebSocketDisconnect
from sqlalchemy import select

from app.core.database import SessionLocal
from app.models import AICommentary, Ball, Match
from app.services.cricket_engine import ball_to_schema
from app.services.ws_manager import ws_hub

router = APIRouter(tags=["websocket"])


def load_missed_balls(match_id: str, since_seq: int, db_session_factory=SessionLocal):
    with db_session_factory() as db:
        match = db.get(Match, match_id)
        if not match:
            return None
        balls = list(
            db.scalars(
                select(Ball)
                .where(Ball.match_id == match_id, Ball.seq > since_seq)
                .order_by(Ball.seq.asc())
            )
        )
        seqs = [b.seq for b in balls]
        commentary_map = {}
        if seqs:
            for c in db.scalars(
                select(AICommentary).where(AICommentary.match_id == match_id, AICommentary.ball_seq.in_(seqs))
            ):
                commentary_map[c.ball_seq] = c
        return [ball_to_schema(b, commentary_map.get(b.seq)) for b in balls]


@router.websocket("/ws")
async def match_websocket(
    websocket: WebSocket,
    matchId: str = Query(default="demo"),
    since: int = Query(default=0, ge=0),
):
    """
    Native WebSocket endpoint: /ws?matchId=demo&since=0
    Replays all balls with seq > since in ascending order before streaming live balls.
    """
    await websocket.accept()
    client = ws_hub.register_pending_client(websocket, matchId, since)
    session_factory = getattr(websocket.app.state, "db_session_factory", SessionLocal)

    try:
        missed = await asyncio.to_thread(load_missed_balls, matchId, since, session_factory)
        if missed is None:
            await websocket.send_text(json.dumps({"type": "error", "detail": f"Match '{matchId}' not found"}))
            await websocket.close(code=1008)
            return

        await ws_hub.send_replay_and_go_live(client, missed)

        while True:
            raw = await websocket.receive_text()
            if raw == "ping":
                await websocket.send_text(json.dumps({"type": "pong"}))
    except WebSocketDisconnect:
        pass
    except Exception:
        pass
    finally:
        ws_hub.unregister_client(client)
