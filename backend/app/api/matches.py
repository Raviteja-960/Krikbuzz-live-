from typing import List, Optional
from fastapi import APIRouter, Body, Depends, HTTPException, Query, Request, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import require_admin
from app.core.database import SessionLocal, get_db
from app.models import AICommentary, Ball, Match, User
from app.schemas.cricket import (
    BallsSinceResponse,
    MatchDetailResponse,
    MatchSummary,
    SimulateRequest,
    SimulateResponse,
)
from app.services.cricket_engine import (
    DeliveryOutcome,
    ball_to_schema,
    build_match_detail,
    build_match_summary,
)
from app.services.simulator import simulator_manager
from app.services.ws_manager import ws_hub

router = APIRouter(prefix="/api/matches", tags=["matches"])


@router.get("")
def list_matches(db: Session = Depends(get_db)) -> dict[str, List[MatchSummary]]:
    """List all matches including the always-live 'demo' IPL match and international fixtures."""
    order_rank = {"demo": 0, "intl-t20": 1, "intl-odi": 2, "intl-test": 3}
    matches = list(db.scalars(select(Match).order_by(Match.created_at.asc())))
    matches.sort(key=lambda m: (order_rank.get(m.id, 99), m.id))
    return {"matches": [build_match_summary(db, m) for m in matches]}


@router.get("/{match_id}", response_model=MatchDetailResponse)
def get_match_detail(match_id: str, db: Session = Depends(get_db)):
    """Return full scoreboard, batting/bowling cards, and recent balls for a match."""
    match = db.get(Match, match_id)
    if not match:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Match not found")
    return build_match_detail(db, match)


@router.get("/{match_id}/balls", response_model=BallsSinceResponse)
def get_balls_since(
    match_id: str,
    since: int = Query(default=0, ge=0, description="Return all deliveries with seq > since"),
    db: Session = Depends(get_db),
):
    """Return all balls for the match strictly after 'since' in ascending seq order."""
    match = db.get(Match, match_id)
    if not match:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Match not found")

    balls = list(
        db.scalars(
            select(Ball)
            .where(Ball.match_id == match_id, Ball.seq > since)
            .order_by(Ball.seq.asc())
        )
    )
    seqs = [b.seq for b in balls]
    commentary_map = {}
    if seqs:
        for item in db.scalars(
            select(AICommentary).where(AICommentary.match_id == match_id, AICommentary.ball_seq.in_(seqs))
        ):
            commentary_map[item.ball_seq] = item

    return BallsSinceResponse(balls=[ball_to_schema(b, commentary_map.get(b.seq)) for b in balls])


@router.post("/{match_id}/simulate", response_model=SimulateResponse)
async def simulate_match(
    match_id: str,
    request: Request,
    payload: Optional[SimulateRequest] = Body(default=None),
    _admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    """Admin-only simulator control (step a ball, start, stop, or reset cycle)."""
    match = db.get(Match, match_id)
    if not match:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Match not found")

    req = payload or SimulateRequest()
    session_factory = getattr(request.app.state, "db_session_factory", SessionLocal)

    if req.action == "start":
        match.simulator_running = True
        db.commit()
        return SimulateResponse(status="started", simulator_running=True)

    if req.action == "stop":
        match.simulator_running = False
        db.commit()
        return SimulateResponse(status="stopped", simulator_running=False)

    if req.action == "reset":
        match = await simulator_manager.reset_cycle(match_id, session_factory=session_factory)
        await ws_hub.broadcast_scoreboard(match_id)
        return SimulateResponse(status="reset", simulator_running=match.simulator_running)

    # Default action == "step": serialize with simulator_manager._step_lock to prevent seq collision
    has_override = any(
        val is not None
        for val in (req.runs_batter, req.extra_type, req.extra_runs, req.is_wicket, req.wicket_type)
    )
    outcome = None
    if has_override:
        outcome = DeliveryOutcome(
            runs_batter=req.runs_batter or 0,
            extra_type=req.extra_type,
            extra_runs=req.extra_runs or 0,
            is_wicket=bool(req.is_wicket),
            wicket_type=req.wicket_type,
        )

    result = await simulator_manager.emit_delivery(
        match_id=match_id,
        outcome=outcome,
        session_factory=session_factory,
    )
    return SimulateResponse(
        status="stepped",
        simulator_running=match.simulator_running,
        ball=result.ball_event,
    )
