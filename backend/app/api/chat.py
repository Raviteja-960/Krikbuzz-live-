from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.database import get_db
from app.models import ChatMessage, Match, User
from app.schemas.engagement import ChatCreateRequest, ChatListResponse, ChatMessageResponse
from app.services.ai_service import ModerationUnavailableError, ai_service
from app.services.rate_limiter import chat_rate_limiter
from app.services.ws_manager import ws_hub

router = APIRouter(prefix="/api/matches", tags=["chat"])


@router.get("/{match_id}/chat", response_model=ChatListResponse)
def list_chat_messages(match_id: str, limit: int = 50, db: Session = Depends(get_db)):
    """Return recent approved fan chat messages for a match."""
    match = db.get(Match, match_id)
    if not match:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Match not found")

    safe_limit = max(1, min(limit, 100))
    rows = list(
        db.scalars(
            select(ChatMessage)
            .where(ChatMessage.match_id == match_id, ChatMessage.moderation_status == "approved")
            .order_by(ChatMessage.created_at.desc())
            .limit(safe_limit)
        )
    )
    rows.reverse()
    return ChatListResponse(messages=[ChatMessageResponse.model_validate(r) for r in rows])


@router.post("/{match_id}/chat", response_model=ChatMessageResponse, status_code=status.HTTP_201_CREATED)
async def post_chat_message(
    match_id: str,
    payload: ChatCreateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Post a fan chat message:
    - Enforces 5 messages / 10 seconds per user (HTTP 429)
    - Moderates via Gemini AI (HTTP 422 on abuse, HTTP 503 if moderation unavailable)
    - Persists & broadcasts approved messages over WebSocket
    """
    match = db.get(Match, match_id)
    if not match:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Match not found")

    allowed_rate, retry_after = chat_rate_limiter.check_and_consume(current_user.id)
    if not allowed_rate:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=f"Rate limit exceeded: max 5 messages per 10 seconds. Retry in {retry_after}s.",
            headers={"Retry-After": str(retry_after)},
        )

    try:
        mod = await ai_service.moderate_chat_message(payload.text)
    except ModerationUnavailableError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(exc),
        ) from exc

    if not mod.allowed:
        # Audit rejected message in DB but NEVER broadcast it
        rejected = ChatMessage(
            match_id=match_id,
            user_id=current_user.id,
            user_name=current_user.name,
            user_role=current_user.role,
            text=payload.text,
            moderation_status="rejected",
            moderation_reason=mod.reason[:250],
        )
        db.add(rejected)
        db.commit()
        raise HTTPException(
            status_code=422,
            detail=f"Message blocked by AI moderation: {mod.reason}",
        )

    msg = ChatMessage(
        match_id=match_id,
        user_id=current_user.id,
        user_name=current_user.name,
        user_role=current_user.role,
        text=payload.text,
        moderation_status="approved",
        moderation_reason=mod.reason[:250],
    )
    db.add(msg)
    db.commit()
    db.refresh(msg)

    msg_schema = ChatMessageResponse.model_validate(msg)
    await ws_hub.broadcast_event(
        match_id,
        {"type": "chat", "matchId": match_id, "message": msg_schema.model_dump(mode="json")},
    )
    return msg_schema
