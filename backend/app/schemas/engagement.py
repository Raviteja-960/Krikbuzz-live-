from datetime import datetime
from typing import List, Literal, Optional
from pydantic import BaseModel, ConfigDict, Field, field_validator


BucketType = Literal["0-5", "6-10", "11+"]


class PredictionCreateRequest(BaseModel):
    innings: int = Field(..., ge=1, le=2)
    over: int = Field(..., ge=1, le=120)
    bucket: BucketType


class PredictionResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    user_id: str
    match_id: str
    cycle_number: int
    innings_number: int
    over_number: int
    bucket: str
    actual_runs: Optional[int] = None
    actual_bucket: Optional[str] = None
    points_awarded: Optional[int] = None
    is_scored: bool
    created_at: datetime


class PredictionListResponse(BaseModel):
    predictions: List[PredictionResponse]


class LeaderboardRow(BaseModel):
    rank: int
    user_id: str
    name: str
    total_points: int
    predictions_count: int
    exact_hits: int
    adjacent_hits: int


class LeaderboardResponse(BaseModel):
    match_id: str
    leaderboard: List[LeaderboardRow]


class ChatCreateRequest(BaseModel):
    text: str = Field(..., min_length=1, max_length=500)

    @field_validator("text")
    @classmethod
    def clean_text(cls, v: str) -> str:
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("Chat message cannot be empty")
        return cleaned


class ChatMessageResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    match_id: str
    user_id: str
    user_name: str
    user_role: str
    text: str
    moderation_status: str
    created_at: datetime


class ChatListResponse(BaseModel):
    messages: List[ChatMessageResponse]


class AskMatchRequest(BaseModel):
    question: str = Field(..., min_length=2, max_length=400)

    @field_validator("question")
    @classmethod
    def clean_question(cls, v: str) -> str:
        cleaned = v.strip()
        if len(cleaned) < 2:
            raise ValueError("Question is too short")
        return cleaned


class AskMatchResponse(BaseModel):
    answer: str
    grounded_source: str = "database"
    model: Optional[str] = None
