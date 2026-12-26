import uuid
from datetime import datetime, timezone
from typing import Optional
from sqlalchemy import Boolean, DateTime, Float, ForeignKey, Integer, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class Team(Base):
    __tablename__ = "teams"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    name: Mapped[str] = mapped_column(String(100), nullable=False, unique=True)
    short_name: Mapped[str] = mapped_column(String(10), nullable=False)
    primary_color: Mapped[str] = mapped_column(String(20), nullable=False, default="#10b981")
    secondary_color: Mapped[str] = mapped_column(String(20), nullable=False, default="#064e3b")


class Player(Base):
    __tablename__ = "players"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    team_id: Mapped[str] = mapped_column(String(36), ForeignKey("teams.id", ondelete="CASCADE"), index=True, nullable=False)
    name: Mapped[str] = mapped_column(String(100), nullable=False)
    role: Mapped[str] = mapped_column(String(40), nullable=False, default="batsman")
    batting_order: Mapped[int] = mapped_column(Integer, nullable=False, default=1)


class Match(Base):
    __tablename__ = "matches"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    title: Mapped[str] = mapped_column(String(160), nullable=False)
    format: Mapped[str] = mapped_column(String(20), nullable=False, default="T5")
    max_overs: Mapped[int] = mapped_column(Integer, nullable=False, default=5)
    team1_id: Mapped[str] = mapped_column(String(36), ForeignKey("teams.id"), nullable=False)
    team2_id: Mapped[str] = mapped_column(String(36), ForeignKey("teams.id"), nullable=False)
    status: Mapped[str] = mapped_column(String(30), nullable=False, default="live")
    is_simulated: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    current_cycle: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    current_innings: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    next_seq: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    venue: Mapped[str] = mapped_column(String(120), nullable=False, default="Krikbuzz Virtual Arena, Mumbai")
    simulator_running: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    result_text: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)


class Innings(Base):
    __tablename__ = "innings"
    __table_args__ = (
        UniqueConstraint("match_id", "cycle_number", "innings_number", name="uq_innings_match_cycle_num"),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    match_id: Mapped[str] = mapped_column(String(64), ForeignKey("matches.id", ondelete="CASCADE"), index=True, nullable=False)
    cycle_number: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    innings_number: Mapped[int] = mapped_column(Integer, nullable=False)
    batting_team_id: Mapped[str] = mapped_column(String(36), ForeignKey("teams.id"), nullable=False)
    bowling_team_id: Mapped[str] = mapped_column(String(36), ForeignKey("teams.id"), nullable=False)
    runs: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    wickets: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    legal_balls: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    extras: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    target_runs: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    striker_index: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    non_striker_index: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    next_batter_index: Mapped[int] = mapped_column(Integer, nullable=False, default=2)
    bowler_index: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    is_completed: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    ai_summary: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    ai_summary_status: Mapped[str] = mapped_column(String(20), nullable=False, default="pending")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)


class Ball(Base):
    __tablename__ = "balls"
    __table_args__ = (
        UniqueConstraint("match_id", "seq", name="uq_ball_match_seq"),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    match_id: Mapped[str] = mapped_column(String(64), ForeignKey("matches.id", ondelete="CASCADE"), index=True, nullable=False)
    cycle_number: Mapped[int] = mapped_column(Integer, nullable=False, default=1, index=True)
    seq: Mapped[int] = mapped_column(Integer, nullable=False, index=True)
    innings_number: Mapped[int] = mapped_column(Integer, nullable=False)
    over_number: Mapped[int] = mapped_column(Integer, nullable=False)
    ball_in_over: Mapped[int] = mapped_column(Integer, nullable=False)
    batter_id: Mapped[Optional[str]] = mapped_column(String(36), ForeignKey("players.id"), nullable=True)
    batter_name: Mapped[str] = mapped_column(String(100), nullable=False)
    non_striker_id: Mapped[Optional[str]] = mapped_column(String(36), ForeignKey("players.id"), nullable=True)
    non_striker_name: Mapped[str] = mapped_column(String(100), nullable=False)
    bowler_id: Mapped[Optional[str]] = mapped_column(String(36), ForeignKey("players.id"), nullable=True)
    bowler_name: Mapped[str] = mapped_column(String(100), nullable=False)
    runs_batter: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    extra_type: Mapped[Optional[str]] = mapped_column(String(16), nullable=True)
    extra_runs: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    total_runs: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    is_legal: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    is_wicket: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    wicket_type: Mapped[Optional[str]] = mapped_column(String(30), nullable=True)
    dismissed_player_name: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    score_runs: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    score_wickets: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    score_legal_balls: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    score_overs: Mapped[str] = mapped_column(String(12), nullable=False, default="0.0")
    score_run_rate: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
