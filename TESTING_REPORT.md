# Testing Report — Krikbuzz Live

## 1. Automated Unit & Contract Test Suite (`pytest`)
- **Command:** `.\.venv\Scripts\pytest.exe -v` (in `C:\Krikbuzz\backend`)
- **Result:** **19 passed, 0 failed** (`14.49s`)
- **Database Engine Used Locally:** Isolated temporary SQLite database per test (`tmp_path`), with Alembic schema migration (`0001_initial_schema`) verified separately via `alembic upgrade head`.

### Verified Test Matrix
| Test File | Test Cases | Coverage |
| :--- | :--- | :--- |
| `tests/test_auth.py` | 5 passed | `GET /api/health`, signup, login, bcrypt hashing (`$2...`), duplicate email `409`, server-forced `fan` role (ignoring client `role: "admin"`), seeded admin & demo fan login, production `JWT_SECRET` guard, JWT bearer enforcement (`401`). |
| `tests/test_cricket_engine.py` | 3 passed | `format_overs`, `compute_run_rate`, dot/1/2/4/6, wide & no-ball illegal delivery handling, wicket & over completion, multi-cycle demo loop with strictly increasing `seq`. |
| `tests/test_matches_and_simulator.py` | 1 passed | `GET /api/matches` (`demo`), `GET /api/matches/demo/balls?since=...` ascending order, `POST /api/matches/demo/simulate` rejection for unauthenticated (`401`) and `fan` (`403`), admin execution (`200`). |
| `tests/test_websocket_replay.py` | 2 passed | Native `/ws?matchId=demo&since=...` live broadcast + disconnect/reconnect catch-up replay in exact order; race-condition test verifying zero gaps/duplicates when live frames arrive during replay. |
| `tests/test_predictions_leaderboard.py` | 1 passed | Bucket validation (`422`), duplicate rejection (`409`), over-start locking (`409`), extras included in over runs, exact (`10 pts`) & adjacent (`3 pts`) & non-adjacent (`0 pts`) scoring, idempotent non-double scoring, live leaderboard order. |
| `tests/test_chat_moderation.py` | 2 passed | Auth required (`401`), fail-closed `503` when Gemini moderation fails/times out, `422` abusive message block (not persisted as approved / not broadcast), real-time WS `chat` broadcast, `429` after 5 requests in 10s. |
| `tests/test_ai_features.py` | 3 passed | Non-blocking async commentary (`generated` when Gemini succeeds, honest `fallback` on failure), DB-grounded `POST /api/matches/demo/ask` stats & out-of-scope refusal, G2 innings-end 3-highlight summary. |
| `tests/test_contract_and_lock.py` | 2 passed | Single-instance `ServiceLock` duplicate-worker guard, all required REST contract response shapes, SPA serving at `/` and `404` on unknown `/api/*`. |

> **Mocking Scope Note:** In `test_chat_moderation.py` and `test_ai_features.py`, external Gemini API calls (`moderate_chat_message`, `_generate_text`) were monkeypatched because `GEMINI_API_KEY` is not yet configured in the local environment. Live Gemini API verification must be executed after deploying with a valid `GEMINI_API_KEY`.

## 2. 50-Client Concurrent WebSocket Load & Reconnect Test (`tests/load_test_ws.py`)
- **Command:** `.\.venv\Scripts\python.exe tests/load_test_ws.py --spawn-local --clients 50`
- **Server:** Live `uvicorn app.main:app` process with autonomous simulator ticking every `1.0s`
- **Measured Output:**
  - `clients`: `50` (`40` steady live clients + `10` mid-stream disconnect & reconnect clients)
  - `expected_ball_range`: `2..11 (10 balls)`
  - `total_ball_frames_received`: `500` (`100%` delivery rate)
  - `clients_with_gaps`: `0`
  - `clients_with_duplicates`: `0`
  - `clients_missing_tail`: `0`
  - `live_latency_ms_min`: `4.16 ms`
  - `live_latency_ms_avg`: `7.52 ms`
  - `live_latency_ms_p95`: `12.07 ms`
  - `live_latency_ms_max`: `15.23 ms`

### Limitations & Production Caveat
- Localhost loopback latency excludes public internet TLS/network RTT; re-run `python tests/load_test_ws.py --url https://<your-live-domain> --clients 50` against the deployed host after Phase 9 deployment.

## 3. Frontend Production Build Verification
- **Command:** `npm run build` (`tsc -b && vite build` in `C:\Krikbuzz\frontend`)
- **Result:** Passed (`1669 modules transformed`, `dist/index.html` `1.12 kB`, `dist/assets/index-B4-3XG76.css` `46.77 kB`, `dist/assets/index-aYduq0xo.js` `439.93 kB` in `4.37s`).
