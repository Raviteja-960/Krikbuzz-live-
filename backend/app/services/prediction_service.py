from typing import List
from sqlalchemy import func, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models import Ball, Innings, LeaderboardEntry, Match, Prediction, User
from app.schemas.engagement import LeaderboardRow


BUCKET_ORDER = {"0-5": 0, "6-10": 1, "11+": 2}


def runs_to_bucket(runs: int) -> str:
    if runs <= 5:
        return "0-5"
    if runs <= 10:
        return "6-10"
    return "11+"


def compute_prediction_points(predicted_bucket: str, actual_bucket: str) -> int:
    """
    Score a prediction against the actual over runs bucket:
    - Exact match = 10 points
    - Adjacent bucket = 3 points
    - Non-adjacent = 0 points
    """
    diff = abs(BUCKET_ORDER[predicted_bucket] - BUCKET_ORDER[actual_bucket])
    if diff == 0:
        return 10
    if diff == 1:
        return 3
    return 0


class PredictionError(Exception):
    def __init__(self, status_code: int, detail: str):
        self.status_code = status_code
        self.detail = detail
        super().__init__(detail)


def submit_prediction(
    db: Session,
    *,
    user_id: str,
    match_id: str,
    innings_number: int,
    over_number: int,
    bucket: str,
) -> Prediction:
    """Validate over lock & duplicate constraints, then create a prediction."""
    match = db.get(Match, match_id)
    if not match:
        raise PredictionError(404, "Match not found")

    if match.status == "completed":
        raise PredictionError(409, "Match is completed; predictions are locked")

    if over_number < 1 or over_number > match.max_overs:
        raise PredictionError(400, f"Over must be between 1 and {match.max_overs}")

    if innings_number < match.current_innings:
        raise PredictionError(409, f"Innings {innings_number} has already ended; predictions locked")

    # If predicting for the current innings, check if the target over has already started or innings completed
    if innings_number == match.current_innings:
        active_innings = db.scalar(
            select(Innings).where(
                Innings.match_id == match.id,
                Innings.cycle_number == match.current_cycle,
                Innings.innings_number == innings_number,
            )
        )
        if active_innings and active_innings.is_completed:
            raise PredictionError(409, f"Innings {innings_number} is already completed")

        started_ball = db.scalar(
            select(Ball.id).where(
                Ball.match_id == match.id,
                Ball.cycle_number == match.current_cycle,
                Ball.innings_number == innings_number,
                Ball.over_number >= over_number,
            )
        )
        if started_ball is not None:
            raise PredictionError(
                409,
                f"Over {over_number} of innings {innings_number} has already started and is locked",
            )

    existing = db.scalar(
        select(Prediction).where(
            Prediction.user_id == user_id,
            Prediction.match_id == match.id,
            Prediction.cycle_number == match.current_cycle,
            Prediction.innings_number == innings_number,
            Prediction.over_number == over_number,
        )
    )
    if existing:
        raise PredictionError(409, "Duplicate prediction: only one prediction per fan per over is allowed")

    prediction = Prediction(
        user_id=user_id,
        match_id=match.id,
        cycle_number=match.current_cycle,
        innings_number=innings_number,
        over_number=over_number,
        bucket=bucket,
    )
    db.add(prediction)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise PredictionError(409, "Duplicate prediction: only one prediction per fan per over is allowed")

    db.refresh(prediction)
    return prediction


def score_completed_over(
    db: Session,
    *,
    match_id: str,
    cycle_number: int,
    innings_number: int,
    over_number: int,
) -> int:
    """
    Score all unscored predictions for a completed over inside the caller's DB transaction.
    Uses atomic conditional UPDATE (is_scored == False) to prevent double scoring.
    Returns count of newly scored predictions.
    """
    total_over_runs = db.scalar(
        select(func.coalesce(func.sum(Ball.total_runs), 0)).where(
            Ball.match_id == match_id,
            Ball.cycle_number == cycle_number,
            Ball.innings_number == innings_number,
            Ball.over_number == over_number,
        )
    )
    actual_runs = int(total_over_runs or 0)
    actual_bucket = runs_to_bucket(actual_runs)

    pending_predictions = list(
        db.scalars(
            select(Prediction).where(
                Prediction.match_id == match_id,
                Prediction.cycle_number == cycle_number,
                Prediction.innings_number == innings_number,
                Prediction.over_number == over_number,
                Prediction.is_scored.is_(False),
            )
        )
    )

    scored_count = 0
    for pred in pending_predictions:
        points = compute_prediction_points(pred.bucket, actual_bucket)
        res = db.execute(
            update(Prediction)
            .where(Prediction.id == pred.id, Prediction.is_scored.is_(False))
            .values(
                actual_runs=actual_runs,
                actual_bucket=actual_bucket,
                points_awarded=points,
                is_scored=True,
            )
        )
        if res.rowcount != 1:
            continue

        scored_count += 1
        entry = db.scalar(
            select(LeaderboardEntry).where(
                LeaderboardEntry.match_id == match_id,
                LeaderboardEntry.user_id == pred.user_id,
            )
        )
        is_exact = 1 if points == 10 else 0
        is_adj = 1 if points == 3 else 0
        if entry is None:
            db.add(
                LeaderboardEntry(
                    match_id=match_id,
                    user_id=pred.user_id,
                    total_points=points,
                    predictions_count=1,
                    exact_hits=is_exact,
                    adjacent_hits=is_adj,
                )
            )
        else:
            entry.total_points += points
            entry.predictions_count += 1
            entry.exact_hits += is_exact
            entry.adjacent_hits += is_adj

    return scored_count


def get_match_leaderboard(db: Session, match_id: str) -> List[LeaderboardRow]:
    rows = db.execute(
        select(LeaderboardEntry, User.name)
        .join(User, User.id == LeaderboardEntry.user_id)
        .where(LeaderboardEntry.match_id == match_id)
        .order_by(
            LeaderboardEntry.total_points.desc(),
            LeaderboardEntry.exact_hits.desc(),
            LeaderboardEntry.adjacent_hits.desc(),
            LeaderboardEntry.updated_at.asc(),
        )
    ).all()

    return [
        LeaderboardRow(
            rank=idx,
            user_id=entry.user_id,
            name=name,
            total_points=entry.total_points,
            predictions_count=entry.predictions_count,
            exact_hits=entry.exact_hits,
            adjacent_hits=entry.adjacent_hits,
        )
        for idx, (entry, name) in enumerate(rows, start=1)
    ]
