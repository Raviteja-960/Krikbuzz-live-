"""Initial schema for Krikbuzz Live

Revision ID: 0001_initial_schema
Revises:
Create Date: 2026-12-26 15:40:00
"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa

revision: str = "0001_initial_schema"
down_revision: Union[str, None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "users",
        sa.Column("id", sa.String(length=36), primary_key=True),
        sa.Column("email", sa.String(length=255), nullable=False),
        sa.Column("name", sa.String(length=120), nullable=False),
        sa.Column("password_hash", sa.String(length=255), nullable=False),
        sa.Column("role", sa.String(length=20), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_users_email", "users", ["email"], unique=True)

    op.create_table(
        "teams",
        sa.Column("id", sa.String(length=36), primary_key=True),
        sa.Column("name", sa.String(length=100), nullable=False, unique=True),
        sa.Column("short_name", sa.String(length=10), nullable=False),
        sa.Column("primary_color", sa.String(length=20), nullable=False),
        sa.Column("secondary_color", sa.String(length=20), nullable=False),
    )

    op.create_table(
        "players",
        sa.Column("id", sa.String(length=36), primary_key=True),
        sa.Column("team_id", sa.String(length=36), sa.ForeignKey("teams.id", ondelete="CASCADE"), nullable=False),
        sa.Column("name", sa.String(length=100), nullable=False),
        sa.Column("role", sa.String(length=40), nullable=False),
        sa.Column("batting_order", sa.Integer(), nullable=False),
    )
    op.create_index("ix_players_team_id", "players", ["team_id"], unique=False)

    op.create_table(
        "matches",
        sa.Column("id", sa.String(length=64), primary_key=True),
        sa.Column("title", sa.String(length=160), nullable=False),
        sa.Column("format", sa.String(length=20), nullable=False),
        sa.Column("max_overs", sa.Integer(), nullable=False),
        sa.Column("team1_id", sa.String(length=36), sa.ForeignKey("teams.id"), nullable=False),
        sa.Column("team2_id", sa.String(length=36), sa.ForeignKey("teams.id"), nullable=False),
        sa.Column("status", sa.String(length=30), nullable=False),
        sa.Column("is_simulated", sa.Boolean(), nullable=False),
        sa.Column("current_cycle", sa.Integer(), nullable=False),
        sa.Column("current_innings", sa.Integer(), nullable=False),
        sa.Column("next_seq", sa.Integer(), nullable=False),
        sa.Column("venue", sa.String(length=120), nullable=False),
        sa.Column("simulator_running", sa.Boolean(), nullable=False),
        sa.Column("result_text", sa.String(length=255), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
    )

    op.create_table(
        "innings",
        sa.Column("id", sa.String(length=36), primary_key=True),
        sa.Column("match_id", sa.String(length=64), sa.ForeignKey("matches.id", ondelete="CASCADE"), nullable=False),
        sa.Column("cycle_number", sa.Integer(), nullable=False),
        sa.Column("innings_number", sa.Integer(), nullable=False),
        sa.Column("batting_team_id", sa.String(length=36), sa.ForeignKey("teams.id"), nullable=False),
        sa.Column("bowling_team_id", sa.String(length=36), sa.ForeignKey("teams.id"), nullable=False),
        sa.Column("runs", sa.Integer(), nullable=False),
        sa.Column("wickets", sa.Integer(), nullable=False),
        sa.Column("legal_balls", sa.Integer(), nullable=False),
        sa.Column("extras", sa.Integer(), nullable=False),
        sa.Column("target_runs", sa.Integer(), nullable=True),
        sa.Column("striker_index", sa.Integer(), nullable=False),
        sa.Column("non_striker_index", sa.Integer(), nullable=False),
        sa.Column("next_batter_index", sa.Integer(), nullable=False),
        sa.Column("bowler_index", sa.Integer(), nullable=False),
        sa.Column("is_completed", sa.Boolean(), nullable=False),
        sa.Column("ai_summary", sa.Text(), nullable=True),
        sa.Column("ai_summary_status", sa.String(length=20), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.UniqueConstraint("match_id", "cycle_number", "innings_number", name="uq_innings_match_cycle_num"),
    )
    op.create_index("ix_innings_match_id", "innings", ["match_id"], unique=False)

    op.create_table(
        "balls",
        sa.Column("id", sa.String(length=36), primary_key=True),
        sa.Column("match_id", sa.String(length=64), sa.ForeignKey("matches.id", ondelete="CASCADE"), nullable=False),
        sa.Column("cycle_number", sa.Integer(), nullable=False),
        sa.Column("seq", sa.Integer(), nullable=False),
        sa.Column("innings_number", sa.Integer(), nullable=False),
        sa.Column("over_number", sa.Integer(), nullable=False),
        sa.Column("ball_in_over", sa.Integer(), nullable=False),
        sa.Column("batter_id", sa.String(length=36), sa.ForeignKey("players.id"), nullable=True),
        sa.Column("batter_name", sa.String(length=100), nullable=False),
        sa.Column("non_striker_id", sa.String(length=36), sa.ForeignKey("players.id"), nullable=True),
        sa.Column("non_striker_name", sa.String(length=100), nullable=False),
        sa.Column("bowler_id", sa.String(length=36), sa.ForeignKey("players.id"), nullable=True),
        sa.Column("bowler_name", sa.String(length=100), nullable=False),
        sa.Column("runs_batter", sa.Integer(), nullable=False),
        sa.Column("extra_type", sa.String(length=16), nullable=True),
        sa.Column("extra_runs", sa.Integer(), nullable=False),
        sa.Column("total_runs", sa.Integer(), nullable=False),
        sa.Column("is_legal", sa.Boolean(), nullable=False),
        sa.Column("is_wicket", sa.Boolean(), nullable=False),
        sa.Column("wicket_type", sa.String(length=30), nullable=True),
        sa.Column("dismissed_player_name", sa.String(length=100), nullable=True),
        sa.Column("score_runs", sa.Integer(), nullable=False),
        sa.Column("score_wickets", sa.Integer(), nullable=False),
        sa.Column("score_legal_balls", sa.Integer(), nullable=False),
        sa.Column("score_overs", sa.String(length=12), nullable=False),
        sa.Column("score_run_rate", sa.Float(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.UniqueConstraint("match_id", "seq", name="uq_ball_match_seq"),
    )
    op.create_index("ix_balls_match_id", "balls", ["match_id"], unique=False)
    op.create_index("ix_balls_cycle_number", "balls", ["cycle_number"], unique=False)
    op.create_index("ix_balls_seq", "balls", ["seq"], unique=False)

    op.create_table(
        "predictions",
        sa.Column("id", sa.String(length=36), primary_key=True),
        sa.Column("user_id", sa.String(length=36), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("match_id", sa.String(length=64), sa.ForeignKey("matches.id", ondelete="CASCADE"), nullable=False),
        sa.Column("cycle_number", sa.Integer(), nullable=False),
        sa.Column("innings_number", sa.Integer(), nullable=False),
        sa.Column("over_number", sa.Integer(), nullable=False),
        sa.Column("bucket", sa.String(length=10), nullable=False),
        sa.Column("actual_runs", sa.Integer(), nullable=True),
        sa.Column("actual_bucket", sa.String(length=10), nullable=True),
        sa.Column("points_awarded", sa.Integer(), nullable=True),
        sa.Column("is_scored", sa.Boolean(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.UniqueConstraint(
            "user_id", "match_id", "cycle_number", "innings_number", "over_number",
            name="uq_prediction_user_match_cycle_over",
        ),
    )
    op.create_index("ix_predictions_user_id", "predictions", ["user_id"], unique=False)
    op.create_index("ix_predictions_match_id", "predictions", ["match_id"], unique=False)

    op.create_table(
        "leaderboard_entries",
        sa.Column("id", sa.String(length=36), primary_key=True),
        sa.Column("match_id", sa.String(length=64), sa.ForeignKey("matches.id", ondelete="CASCADE"), nullable=False),
        sa.Column("user_id", sa.String(length=36), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("total_points", sa.Integer(), nullable=False),
        sa.Column("predictions_count", sa.Integer(), nullable=False),
        sa.Column("exact_hits", sa.Integer(), nullable=False),
        sa.Column("adjacent_hits", sa.Integer(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.UniqueConstraint("match_id", "user_id", name="uq_leaderboard_match_user"),
    )
    op.create_index("ix_leaderboard_entries_match_id", "leaderboard_entries", ["match_id"], unique=False)
    op.create_index("ix_leaderboard_entries_user_id", "leaderboard_entries", ["user_id"], unique=False)

    op.create_table(
        "chat_messages",
        sa.Column("id", sa.String(length=36), primary_key=True),
        sa.Column("match_id", sa.String(length=64), sa.ForeignKey("matches.id", ondelete="CASCADE"), nullable=False),
        sa.Column("user_id", sa.String(length=36), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("user_name", sa.String(length=120), nullable=False),
        sa.Column("user_role", sa.String(length=20), nullable=False),
        sa.Column("text", sa.Text(), nullable=False),
        sa.Column("moderation_status", sa.String(length=20), nullable=False),
        sa.Column("moderation_reason", sa.String(length=255), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_chat_messages_match_id", "chat_messages", ["match_id"], unique=False)
    op.create_index("ix_chat_messages_user_id", "chat_messages", ["user_id"], unique=False)
    op.create_index("ix_chat_messages_created_at", "chat_messages", ["created_at"], unique=False)

    op.create_table(
        "ai_commentary",
        sa.Column("id", sa.String(length=36), primary_key=True),
        sa.Column("match_id", sa.String(length=64), sa.ForeignKey("matches.id", ondelete="CASCADE"), nullable=False),
        sa.Column("ball_seq", sa.Integer(), nullable=False),
        sa.Column("text", sa.Text(), nullable=False),
        sa.Column("status", sa.String(length=20), nullable=False),
        sa.Column("model_name", sa.String(length=64), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.UniqueConstraint("match_id", "ball_seq", name="uq_commentary_match_seq"),
    )
    op.create_index("ix_ai_commentary_match_id", "ai_commentary", ["match_id"], unique=False)
    op.create_index("ix_ai_commentary_ball_seq", "ai_commentary", ["ball_seq"], unique=False)

    op.create_table(
        "service_locks",
        sa.Column("lock_name", sa.String(length=64), primary_key=True),
        sa.Column("owner_id", sa.String(length=64), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
    )


def downgrade() -> None:
    op.drop_table("service_locks")
    op.drop_table("ai_commentary")
    op.drop_table("chat_messages")
    op.drop_table("leaderboard_entries")
    op.drop_table("predictions")
    op.drop_table("balls")
    op.drop_table("innings")
    op.drop_table("matches")
    op.drop_table("players")
    op.drop_table("teams")
    op.drop_table("users")
