from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.database import get_db
from app.models import Match, Prediction, User
from app.schemas.engagement import (
    LeaderboardResponse,
    PredictionCreateRequest,
    PredictionListResponse,
    PredictionResponse,
)
from app.services.prediction_service import (
    PredictionError,
    get_match_leaderboard,
    submit_prediction,
)

router = APIRouter(prefix="/api/matches", tags=["predictions"])


@router.post("/{match_id}/predictions", response_model=PredictionResponse, status_code=status.HTTP_201_CREATED)
def create_prediction(
    match_id: str,
    payload: PredictionCreateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Submit an over runs bucket prediction before that over begins."""
    try:
        prediction = submit_prediction(
            db,
            user_id=current_user.id,
            match_id=match_id,
            innings_number=payload.innings,
            over_number=payload.over,
            bucket=payload.bucket,
        )
    except PredictionError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.detail) from exc
    return PredictionResponse.model_validate(prediction)


@router.get("/{match_id}/predictions", response_model=PredictionListResponse)
def list_my_predictions(
    match_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """List the authenticated user's predictions for the current cycle of a match."""
    match = db.get(Match, match_id)
    if not match:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Match not found")

    rows = list(
        db.scalars(
            select(Prediction)
            .where(
                Prediction.match_id == match_id,
                Prediction.user_id == current_user.id,
                Prediction.cycle_number == match.current_cycle,
            )
            .order_by(Prediction.innings_number.asc(), Prediction.over_number.asc())
        )
    )
    return PredictionListResponse(predictions=[PredictionResponse.model_validate(r) for r in rows])


@router.get("/{match_id}/leaderboard", response_model=LeaderboardResponse)
def get_leaderboard(match_id: str, db: Session = Depends(get_db)):
    """Return live prediction leaderboard for the match."""
    match = db.get(Match, match_id)
    if not match:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Match not found")
    entries = get_match_leaderboard(db, match_id)
    return LeaderboardResponse(match_id=match_id, leaderboard=entries)
