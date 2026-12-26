# Database Schema — Krikbuzz Live

Migrations are managed with **Alembic** (`backend/alembic/versions/0001_initial_schema.py`) and ORM models live in `backend/app/models/`. All types and constraints are portable across **PostgreSQL (`psycopg` v3)** and **SQLite**.

## Tables & Constraints

### 1. `users`
- `id` (`VARCHAR(36)`, PK)
- `email` (`VARCHAR(255)`, `UNIQUE`, indexed, normalized lowercase)
- `name` (`VARCHAR(120)`)
- `password_hash` (`VARCHAR(255)`, bcrypt cost 12)
- `role` (`VARCHAR(20)`, `"fan"` or `"admin"` — signup always forces `"fan"`)
- `created_at` (`TIMESTAMP WITH TIME ZONE`)

### 2. `teams` & `players`
- `teams`: `id` (PK), `name` (UNIQUE), `short_name`, `primary_color`, `secondary_color`
- `players`: `id` (PK), `team_id` (FK `teams.id` CASCADE), `name`, `role`, `batting_order`

### 3. `matches`
- `id` (`VARCHAR(64)`, PK — `"demo"` for the always-live simulated match)
- `title`, `format`, `max_overs`, `team1_id`, `team2_id`, `status`, `is_simulated`
- `current_cycle` (`INTEGER`), `current_innings` (`INTEGER`), `next_seq` (`INTEGER` — monotonic per match)
- `venue`, `simulator_running` (`BOOLEAN`), `result_text` (`VARCHAR(255)` nullable)
- `created_at`, `updated_at`

### 4. `innings`
- `id` (PK), `match_id` (FK `matches.id` CASCADE), `cycle_number`, `innings_number`
- `batting_team_id`, `bowling_team_id`, `runs`, `wickets`, `legal_balls`, `extras`, `target_runs`
- Crease pointers: `striker_index`, `non_striker_index`, `next_batter_index`, `bowler_index`
- `is_completed`, `ai_summary` (`TEXT`), `ai_summary_status` (`"pending" | "generated" | "fallback"`)
- **Constraint:** `UNIQUE(match_id, cycle_number, innings_number)`

### 5. `balls`
- `id` (PK), `match_id` (FK CASCADE), `cycle_number`, `seq` (indexed), `innings_number`, `over_number` (1-based), `ball_in_over`
- `batter_id`, `batter_name`, `non_striker_id`, `non_striker_name`, `bowler_id`, `bowler_name`
- `runs_batter`, `extra_type` (`null | "wide" | "noball" | "bye" | "legbye"`), `extra_runs`, `total_runs`, `is_legal`
- `is_wicket`, `wicket_type`, `dismissed_player_name`
- Snapshot after ball: `score_runs`, `score_wickets`, `score_legal_balls`, `score_overs`, `score_run_rate`
- `created_at`
- **Constraint:** `UNIQUE(match_id, seq)`

### 6. `predictions`
- `id` (PK), `user_id` (FK CASCADE), `match_id` (FK CASCADE), `cycle_number`, `innings_number`, `over_number`
- `bucket` (`"0-5" | "6-10" | "11+"`)
- `actual_runs`, `actual_bucket`, `points_awarded`, `is_scored` (`BOOLEAN`), `created_at`
- **Constraint:** `UNIQUE(user_id, match_id, cycle_number, innings_number, over_number)`

### 7. `leaderboard_entries`
- `id` (PK), `match_id` (FK CASCADE), `user_id` (FK CASCADE)
- `total_points`, `predictions_count`, `exact_hits`, `adjacent_hits`, `updated_at`
- **Constraint:** `UNIQUE(match_id, user_id)`

### 8. `chat_messages`
- `id` (PK), `match_id` (FK CASCADE), `user_id` (FK CASCADE), `user_name`, `user_role`
- `text` (`TEXT`), `moderation_status` (`"approved" | "rejected"`), `moderation_reason`, `created_at`

### 9. `ai_commentary`
- `id` (PK), `match_id` (FK CASCADE), `ball_seq`, `text`, `status` (`"pending" | "generated" | "fallback"`), `model_name`, `created_at`, `updated_at`
- **Constraint:** `UNIQUE(match_id, ball_seq)`

### 10. `service_locks`
- `lock_name` (PK), `owner_id`, `expires_at` — DB lease preventing duplicate simulator loops across multiple workers.
