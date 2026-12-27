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

---

## Neon PostgreSQL Safe Migration Plan (Before January 31, 2027)

Render Free PostgreSQL (`krikbuzz-postgres`) expires 30 days after creation, while competition availability requires live uptime through **January 31, 2027**. Do **not** migrate prematurely while the current Render database is healthy; execute this cutover cleanly ~5–10 days before expiry (~20–24 Jan 2027) and keep the original Render database intact until Neon is verified.

### 1. Pre-Migration Schema & Health Verification (Completed Offline & Live)
- Alembic schema parity checked (`alembic check` exited `0`; `alembic upgrade head --sql` under `PostgresqlImpl` generates valid PostgreSQL DDL for `alembic_version` plus all 11 tables).
- Live Render endpoints confirm healthy read/write DB persistence (`GET /api/health` → `200`, `GET /api/matches` advancing monotonic `seq`).
- Note: [config.py](backend/app/core/config.py) automatically converts `postgres://` and `postgresql://` connection strings to `postgresql+psycopg://` for SQLAlchemy 2 + `psycopg` v3.

### 2. Pause Simulator Writes Briefly & Back Up Render PostgreSQL
1. Optional clean write freeze (admin token required): call `POST /api/matches/demo/simulate` with `{"action":"stop"}` (and same for `intl-t20`, `intl-odi`, `intl-test`) so `next_seq` stays frozen during snapshot export.
2. Obtain **External Database URL** from Render Dashboard (`krikbuzz-postgres` → **Info**). Never commit this URL or dump files to Git.
3. Take a custom-format backup (`pg_dump`):
   ```powershell
   pg_dump "$env:RENDER_POSTGRES_EXTERNAL_URL" --format=custom --no-owner --no-acl -f krikbuzz_backup.dump
   ```

### 3. Provision Neon PostgreSQL & Restore Data
1. Sign in at `console.neon.tech` → **New Project** (`krikbuzz-live`) → copy the direct `postgresql://USER:PASSWORD@HOST/neondb?sslmode=require` URI.
2. Restore the dump cleanly into Neon:
   ```powershell
   pg_restore --no-owner --no-acl --clean --if-exists -d "$env:NEON_DATABASE_URL" krikbuzz_backup.dump
   ```
   *(If setting up an empty Neon DB instead of restoring an existing state, run `cd backend && alembic upgrade head` with `DATABASE_URL=$env:NEON_DATABASE_URL` and let app startup seed teams/matches/users idempotently.)*
3. Verify Alembic revision & row-count parity between Render and Neon:
   ```powershell
   $env:DATABASE_URL = $env:NEON_DATABASE_URL
   cd C:\Krikbuzz\backend
   .\.venv\Scripts\alembic.exe current
   ```
   Confirm revision `0001_initial_schema (head)` and verify row counts on `users`, `matches`, `innings`, `balls`, `predictions`, `leaderboard_entries`, and `chat_messages` match Render Postgres.

### 4. Switch Render Web Service & Verify Live Cutover
1. In Render Dashboard → **krikbuzz-live-9obk** → **Environment** → edit `DATABASE_URL` → paste your Neon URI (`?sslmode=require`) → **Save Changes**.
2. Click **Manual Deploy** → **Deploy latest commit** and inspect Deploy Logs (`Running upgrade -> 0001_initial_schema`, `Simulator loop started`).
3. If paused in step 2, call `POST /api/matches/{id}/simulate` with `{"action":"start"}` (or reboot triggers `simulator_running=True` for un-paused matches).
4. Verify live endpoints on `https://krikbuzz-live-9obk.onrender.com`:
   - `GET /api/health` → `200 {"status":"ok"}`
   - `GET /api/matches` → preserved `latest_seq` continues incrementing cleanly
   - Existing user login (`POST /api/auth/login`) and leaderboard (`GET /api/matches/demo/leaderboard`) match pre-migration data.

### 5. Original Database Retention Rule
- **Do NOT delete `krikbuzz-postgres` during cutover.** Keep it untouched for at least 48–72 hours after Neon verification succeeds, then delete local `.dump` files securely without ever committing them to Git.
