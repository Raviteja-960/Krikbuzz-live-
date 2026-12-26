from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.schemas.engagement import AskMatchRequest, AskMatchResponse
from app.services.ai_service import ai_service

router = APIRouter(prefix="/api/matches", tags=["ask"])


@router.post("/{match_id}/ask", response_model=AskMatchResponse)
async def ask_the_match(
    match_id: str,
    payload: AskMatchRequest,
    db: Session = Depends(get_db),
):
    """Answer questions about the match strictly grounded in stored database records."""
    try:
        result = await ai_service.answer_match_question(db, match_id=match_id, question=payload.question)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    return AskMatchResponse(**result)
