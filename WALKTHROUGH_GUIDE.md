# 20-Minute Code Walkthrough Guide — Krikbuzz Live

Use this script to walk reviewers clearly through every architectural layer and code line in 20 minutes.

## Minutes 0–3: System Overview & Stack Decisions
- Open `PROJECT_ARCHITECTURE.md` and `backend/app/main.py`.
- Explain why FastAPI + SQLAlchemy 2.0 + native FastAPI WebSockets + React/Vite/Tailwind were selected, and how `app/main.py` supports both single-origin SPA serving and split Vercel+Render deployment.
- Point out `app/core/config.py`: env-driven secrets (`JWT_SECRET`, `DATABASE_URL`, `GEMINI_API_KEY`, `ADMIN_PASSWORD`) and URL normalization (`postgres://` → `postgresql+psycopg://`).

## Minutes 3–6: Database Schema & Auth Security
- Walk through `backend/app/models/` and `backend/alembic/versions/0001_initial_schema.py`.
- Highlight key DB-enforced integrity guarantees:
  - `UniqueConstraint("match_id", "seq")` on `balls`
  - `UniqueConstraint("user_id", "match_id", "cycle_number", "innings_number", "over_number")` on `predictions`
  - `ServiceLock` table (`service_locks`) for multi-worker simulator coordination
- Open `backend/app/core/security.py`, `backend/app/api/deps.py`, and `backend/app/api/auth.py`:
  - Show `bcrypt.hashpw` (`rounds=12`), `PyJWT` token generation/verification, `signup` forcing `role="fan"`, and `require_admin` returning `403` for non-admin users.

## Minutes 6–10: Cricket Scoring Engine & Continuous Simulator
- Open `backend/app/services/cricket_engine.py`:
  - Show `format_overs` and `compute_run_rate` using `legal_balls` only (excluding `wide` and `noball`).
  - Walk through `apply_delivery`: atomic transaction updating innings runs/wickets/legal_balls, striker/non-striker rotation, wicket progression, end-of-over bowler rotation, and `_ensure_next_cycle` keeping `match.next_seq` monotonically increasing across demo loops.
- Open `backend/app/services/simulator.py`:
  - Show `acquire_or_renew_lease` (`ServiceLock` 12s lease) and `asyncio.to_thread` offloading so DB I/O never blocks the event loop.

## Minutes 10–14: Race-Free WebSocket Replay & 50-Client Fan-Out
- Open `backend/app/services/ws_manager.py` and `backend/app/api/ws.py`:
  - Explain the exact subscribe-before-query race fix (`register_pending_client` → `asyncio.to_thread(load_missed_balls)` → `while client.pending_balls` drain → atomic `replay_done = True`).
  - Show single serialization + `asyncio.gather` concurrent fan-out with 2s per-client send timeouts.
  - Reference `backend/tests/load_test_ws.py` and `TESTING_REPORT.md` (50 clients, 500 frames, 0 gaps, 10.59ms avg latency).

## Minutes 14–17: Predictions, Leaderboard & Moderated Chat
- Open `backend/app/services/prediction_service.py`:
  - Over locking (`Ball.over_number >= over_number`), atomic `UPDATE ... WHERE is_scored = False` preventing double scoring, exact `10 pts` / adjacent `3 pts` logic, and `LeaderboardEntry` updates inside the ball-completion transaction.
- Open `backend/app/services/rate_limiter.py` and `backend/app/api/chat.py`:
  - Sliding-window `5 requests / 10s` per `user_id` (`429`), AI moderation (`422` block), and strict fail-closed `503` when moderation is unavailable.

## Minutes 17–20: AI Commentary, Grounded Ask the Match & Frontend UX
- Open `backend/app/services/ai_service.py`:
  - Asynchronous ball commentary (`status="pending"` → `"generated"` / `"fallback"` without blocking WS).
  - Grounded Ask the Match (`build_grounded_match_facts` computes exact stats in Python/SQL before Gemini formats the answer, refusing external/missing info).
- Open `frontend/src/context/MatchContext.tsx` and `frontend/src/components/ScoreboardCard.tsx`:
  - Live WebSocket reconnect with `since=lastSeqRef.current`, offline PWA cache (`localStorage` + `public/sw.js`), wicket browser alerts, and voice Q&A (`SpeechRecognition`).
