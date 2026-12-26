# 20-Minute AI Walkthrough Guide — Krikbuzz Live

A step-by-step presenter script explaining every file, endpoint, and design choice in simple language.

---

## 0–2 Min: Project Introduction & Problem Statement
- **Screen to open:** Live Match Centre (`/`) + [README.md](README.md).
- **What to demonstrate:** Show the live scoreboard (`MUM vs BLR`, plus `IND vs AUS` T20I, `IND vs ENG` ODI, `IND vs RSA` Test) updating automatically without page refresh.
- **What to explain:** Millions of fans watch live cricket simultaneously—scores must broadcast in under 1 second, reconnecting phones must catch up without losing balls, and AI features (commentary, moderation, Q&A) must never slow down or fabricate numbers.
- **Clarify simulation honesty:** Point out the `"SIMULATED LIVE"` badge and notice—scores are driven by our backend simulator, not real international broadcasts.

---

## 2–5 Min: System Architecture & Tech Stack
- **Screen to open:** [ARCHITECTURE.md](ARCHITECTURE.md) + [backend/app/main.py](backend/app/main.py).
- **What to explain:**
  - Single lightweight **FastAPI** backend + **React / Vite / Tailwind** frontend (chosen for low memory usage on Windows without Docker).
  - Single-origin serving in `create_app()` (`main.py`) serves `frontend/dist` alongside `/api/*` and `/ws` so CORS/WebSocket proxy failures are avoided on Render.
  - **SQLAlchemy 2.0 + Alembic** runs identically on SQLite locally and PostgreSQL (`psycopg` v3) in production.

---

## 5–8 Min: Authentication & Database
- **Screens & Files:** `/login`, `/signup` (show custom hero artwork) + [backend/app/models/cricket.py](backend/app/models/cricket.py), [backend/app/core/security.py](backend/app/core/security.py), [backend/app/api/auth.py](backend/app/api/auth.py), [backend/app/api/deps.py](backend/app/api/deps.py).
- **APIs to mention:** `POST /api/auth/signup`, `POST /api/auth/login`, `POST /api/matches/demo/simulate`.
- **What to explain:**
  - Passwords are salted and hashed with `bcrypt` (`rounds=12`).
  - `signup` ignores any client-supplied `role` and always assigns `"fan"`; `require_admin` checks `current_user.role == "admin"` on the server (`403` for fans).
  - Unique DB constraints protect data integrity: `(match_id, seq)` on `balls` and `(user_id, match_id, cycle_number, innings_number, over_number)` on `predictions`.

---

## 8–12 Min: Live Scoreboard, Ball Simulator, WebSocket & Replay
- **Screens & Files:** `/admin` + `/` + [backend/app/services/cricket_engine.py](backend/app/services/cricket_engine.py), [backend/app/services/simulator.py](backend/app/services/simulator.py), [backend/app/services/ws_manager.py](backend/app/services/ws_manager.py), [backend/app/api/ws.py](backend/app/api/ws.py).
- **APIs to call:** `GET /api/matches/demo/balls?since=<seq>`, `WS /ws?matchId=demo&since=<seq>`, `POST /api/matches/demo/simulate`.
- **What to explain:**
  - **Cricket Math (`cricket_engine.py`):** Wides and no-balls add runs but do **not** increment `legal_balls` (`format_overs` uses `legal_balls // 6 . legal_balls % 6`).
  - **Monotonic `seq`:** Across demo cycle loops (`cycle_number` 1→2→3), `Match.next_seq` never resets, so `?since=<seq>` replay never breaks.
  - **Race-Free Replay (`ws_manager.py`):** `register_pending_client` buffers any live balls emitted *while* `load_missed_balls` runs (`asyncio.to_thread`), flushes DB replay first, drains buffered live balls deduplicated by `last_sent_seq`, then goes live.
  - **Simulator Safety:** `ServiceLock` DB lease prevents duplicate simulators if multiple workers start; `_step_lock` serializes background ticks and admin `/simulate` steps.

---

## 12–15 Min: Predictions & Leaderboard
- **Screens & Files:** Predict & Ranks panels + [backend/app/services/prediction_service.py](backend/app/services/prediction_service.py).
- **APIs:** `POST /api/matches/demo/predictions`, `GET /api/matches/demo/leaderboard`.
- **What to explain:**
  - Fans pick `0-5`, `6-10`, or `11+` before an over begins. Once a delivery with `over_number >= target` exists, predictions reject with `HTTP 409`.
  - When the 6th legal ball finishes, `score_completed_over` runs inside the same DB transaction (`UPDATE ... WHERE is_scored = False`) to prevent double-scoring and awards `10` (exact), `3` (adjacent), or `0` points, broadcasting updated standings via WebSocket.

---

## 15–18 Min: AI Commentary, Moderation & Ask the Match
- **Screens & Files:** Live Commentary, Fan Chat, Ask the Match AI + [backend/app/services/ai_service.py](backend/app/services/ai_service.py), [backend/app/services/rate_limiter.py](backend/app/services/rate_limiter.py), [backend/app/api/chat.py](backend/app/api/chat.py).
- **APIs:** `POST /api/matches/demo/chat`, `POST /api/matches/demo/ask`.
- **What to explain:**
  - **Non-Blocking Commentary:** Balls save and broadcast over `/ws` immediately (`status="pending"`), while a semaphore-bounded async task asks Gemini for 1 line using *only* that ball's JSON (`status="generated"` or `"fallback"`).
  - **Chat Moderation & Rate Limit:** Keyed by `user_id` (`5 msgs / 10s`, `HTTP 429`). Moderation blocks abuse with `HTTP 422` and fails closed with `HTTP 503` if Gemini is unavailable.
  - **Grounded Ask the Match:** Python/SQL (`build_grounded_match_facts`) calculates exact scores, top batter, top bowler, and extras *first*; Gemini formats only those facts and refuses missing external questions (like weather).

---

## 18–20 Min: Testing, Deployment, Challenges & Future Scope
- **Files:** [TESTING_REPORT.md](TESTING_REPORT.md), [backend/tests/load_test_ws.py](backend/tests/load_test_ws.py), [render.yaml](render.yaml).
- **What to explain:**
  - 19 `pytest` tests + 50-client WS load test (`500/500` frames, `0` gaps, `7.52 ms` avg / `12.07 ms` p95 latency locally).
  - **Real challenge caught & solved:** Synchronous DB queries on the asyncio loop initially stalled 50 simultaneous WS handshakes; offloading DB replay and simulator steps via `asyncio.to_thread` dropped p95 latency to ~12ms.
  - **Future scope:** Redis pub/sub for horizontal multi-instance WS scaling (`G1`).

---

## Likely Technical Questions & Simple Answers
1. *Q: Why didn't your WebSocket miss balls when a client reconnected during a live tick?*
   - A: We register the socket in `ws_hub` with a per-client pending buffer *before* querying the DB for `seq > since`, then flush DB balls, drain buffered balls deduplicating by `seq`, and flip to live mode atomically.
2. *Q: What happens to your live score if Gemini API is slow or down?*
   - A: Nothing blocks the scoreboard—balls commit and broadcast in ~10ms with an honest fallback line, while chat moderation fails closed (`503`) so unmoderated abuse never reaches fans.
3. *Q: How do you prevent double points if two requests score an over at once?*
   - A: Scoring runs inside the delivery commit transaction using an atomic conditional update (`WHERE id = ... AND is_scored = False`) and checks `rowcount == 1`.
4. *Q: Can a user open 5 browser tabs to bypass the chat rate limit?*
   - A: No, `SlidingWindowRateLimiter` tracks timestamps by authenticated `user_id` on the REST endpoint, not by WebSocket connection or client state.
