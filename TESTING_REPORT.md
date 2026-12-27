# Testing Report — Krikbuzz Live

## 1. Live Production Verification (`https://krikbuzz-live-9obk.onrender.com`)
- **Test Date:** `2026-12-27` (`09:16–09:24 IST` / `03:46–03:54 UTC`)
- **Test Environment:** Deployed Render Web Service (`https://krikbuzz-live-9obk.onrender.com`, Cloudflare + Uvicorn `python`, built from GitHub `main` commit `0e5e98e`, Render PostgreSQL `krikbuzz-postgres`)

### Live Endpoint & Feature Matrix
| Area | Operation / Check | HTTP / Outcome | Actual Evidence | Status |
| :--- | :--- | :---: | :--- | :---: |
| **Health** | `GET /api/health` | `200 OK` (`494.6 ms`) | `{"status":"ok"}` (`SELECT 1` DB check succeeded) | **PASS** |
| **Matches & Simulator** | `GET /api/matches`, `/api/matches/demo`, `/balls?since=0` | `200 OK` | Returned 4 simulated fixtures (`demo`, `intl-t20`, `intl-odi`, `intl-test`), advancing cleanly (`seq 88 -> 90 -> 166 -> 168 -> 220`); frontend HTML, JS (`439934` B), CSS (`46771` B), PWA/static assets (`200`), and `1280x900` browser QA (`0` console errors) passed | **PASS** |
| **User Auth & Roles** | `POST /auth/signup`, `/login`, `GET /auth/me`, `POST /demo/simulate` | `201` / `409` / `200` / `401` / `403` | Signup ignored `"role": "admin"` and forced `"fan"`; duplicate rejected `409`; invalid password `401`; `/auth/me` unauth `401` & auth `200`; demo fan `fan@krikbuzz.live` logged in `200`; fan blocked from `/simulate` (`403 Admin privileges required`) | **PASS** |
| **Predictions & Leaderboard** | `POST /demo/predictions`, `POST /intl-test/predictions`, `GET /demo/leaderboard` | `422` / `409` / `201` / `200` | Invalid bucket `422`; started over locked `409`; open `demo` `Inn 1 Ov 5` accepted `201`; duplicate `409`; `intl-test` over `75` accepted `201`; after Over 5 finished, live leaderboard returned `QA Fan` at rank 1 with `10` points (`exact_hits: 1`) | **PASS** |
| **50-Client Live WebSocket (`load_test_ws.py`)** | `python tests/load_test_ws.py --url https://krikbuzz-live-9obk.onrender.com --clients 50` | Exit `0` | `50` clients (`40` live + `10` reconnect replay) across `seq 199..203` (`5` balls): **`250 / 250` frames received**, `clients_with_gaps: 0`, `clients_with_duplicates: 0`, `clients_missing_tail: 0`, latency `min 190.89 ms`, `avg 338.53 ms`, `p95 866.14 ms`, `max 1160.23 ms` (`1` tail spike over public TLS; `p95 < 1000 ms`) | **PASS** |
| **Chat Auth, Rate Limit & Fail-Closed Guard** | `POST /api/matches/demo/chat` | `401` / `422` / `503` / `429` | Unauth `401`; obvious severe abuse blocked `422` via local safety filter; 6th rapid message within 10s rejected `429` (`Retry-After: 8.45`); safe messages failed closed with `503` instead of allowing unmoderated chat | **PASS** *(Fail-closed & rate limit)* / **BLOCKED** *(Live Gemini)* |
| **Gemini Content Moderation (Live LLM)** | `POST /api/matches/demo/chat` (`"Exciting cricket match!"`) | `503 Service Unavailable` | `{"detail":"AI moderation service failed"}` — live `GEMINI_API_KEY` is set on Render (`not` unconfigured), but live Gemini API calls threw exceptions | **BLOCKED** |
| **Gemini Ball Commentary (Live LLM)** | `GET /api/matches/demo/balls?since=0` (`seq 1..220`) | `200 OK` | `0 / 220` `'generated'`, **`220 / 220` `'fallback'`** (`Stats Feed`) — non-blocking fallback kept scoreboard & WS working, but Gemini generation failed from `seq=1` onward | **BLOCKED** |
| **Ask the Match** | `POST /api/matches/demo/ask` (top scorer, score/RR, weather refusal) | `200 OK` | Real stats returned accurately (`Rohan Kulkarni 29 (15)`, `MUM 39/0 (4.0)`, weather refused) with `grounded_source: "database_deterministic_fallback"` and `model: null` because live Gemini failed | **PARTIAL PASS** *(DB Grounded PASS; Gemini Formatting BLOCKED)* |
| **Render Dashboard Logs** | Inspect Build & Deploy Logs on `dashboard.render.com` | Unauthenticated | Private behind Render account verification (`dashboard.render.com/verify-email-next`); cannot read directly without user dashboard access | **BLOCKED** |

### Known Production Issues & Limitations Identified
1. **Live Gemini Calls Failing on Render:** `GEMINI_API_KEY` is non-empty on Render (since error was `"AI moderation service failed"` and `"database_deterministic_fallback"`, not `"not configured"`), yet `0/220` deliveries succeeded with `gemini-2.5-flash`. Likely causes: invalid/whitespace key in Render Environment, free-tier quota `0`/exhaustion (`429`), or model access restriction (`403`/`404`). Action needed: inspect Render Deploy Logs + verify `GEMINI_API_KEY` & free-tier quota (`10–15 RPM` vs `2.5s` simulator tick rate), then re-test live AI features.
2. **Tail WebSocket Latency:** Over public TLS from client to Render (`Mumbai` / `BOM` edge), `p95` was `866.14 ms` and `max` reached `1160.23 ms` on 1 frame due to internet/Render Free cold/CPU variance (`0` gaps, `0` duplicates).
3. **Render Free PostgreSQL 30-Day Expiry:** Plan Neon migration before **Jan 31, 2027** per [DATABASE_SCHEMA.md](DATABASE_SCHEMA.md).

---

## 2. Automated Local Unit & Contract Test Suite (`pytest`)
- **Command:** `.\.venv\Scripts\pytest.exe -v` (in `C:\Krikbuzz\backend`)
- **Result:** **19 passed, 0 failed** (`16.86s`, post-edit verification on commit `0e5e98e`)
- **Database Engine Used Locally:** Isolated temporary SQLite database per test (`tmp_path`), with Alembic schema migration parity verified (`alembic check` exit `0`; `alembic upgrade head --sql` for PostgreSQL verified exit `0`).

### Verified Local Test Matrix
| Test File | Test Cases | Coverage |
| :--- | :--- | :--- |
| `tests/test_auth.py` | 5 passed | `GET /api/health`, signup, login, bcrypt hashing (`$2...`), duplicate email `409`, server-forced `fan` role (ignoring client `role: "admin"`), seeded admin & demo fan login, production `JWT_SECRET` guard, JWT bearer enforcement (`401`). |
| `tests/test_cricket_engine.py` | 3 passed | `format_overs`, `compute_run_rate`, dot/1/2/4/6, wide & no-ball illegal delivery handling, wicket & over completion, multi-cycle demo loop with strictly increasing `seq`. |
| `tests/test_matches_and_simulator.py` | 1 passed | `GET /api/matches` (`demo`), `GET /api/matches/demo/balls?since=...` ascending order, `POST /api/matches/demo/simulate` rejection for unauthenticated (`401`) and `fan` (`403`), admin execution (`200`). |
| `tests/test_websocket_replay.py` | 2 passed | Native `/ws?matchId=demo&since=...` live broadcast + disconnect/reconnect catch-up replay in exact order; race-condition test verifying zero gaps/duplicates when live frames arrive during replay. |
| `tests/test_predictions_leaderboard.py` | 1 passed | Bucket validation (`422`), duplicate rejection (`409`), over-start locking (`409`), `intl-test` over `75`/`91` bounds, extras included in over runs, exact (`10 pts`) & adjacent (`3 pts`) & non-adjacent (`0 pts`) scoring, idempotent non-double scoring, live leaderboard order. |
| `tests/test_chat_moderation.py` | 2 passed | Auth required (`401`), fail-closed `503` when Gemini moderation fails/times out, `422` abusive message block (not persisted as approved / not broadcast), real-time WS `chat` broadcast, `429` after 5 requests in 10s. |
| `tests/test_ai_features.py` | 3 passed | Non-blocking async commentary (`generated` when Gemini succeeds, honest `fallback` on failure), DB-grounded `POST /api/matches/demo/ask` stats & out-of-scope refusal, G2 innings-end 3-highlight summary. |
| `tests/test_contract_and_lock.py` | 2 passed | Single-instance `ServiceLock` duplicate-worker guard, all required REST contract response shapes, SPA serving at `/` and `404` on unknown `/api/*`. |

> **Mocking Scope Note:** In `tests/test_chat_moderation.py` and `tests/test_ai_features.py`, external Gemini API calls (`moderate_chat_message`, `_generate_text`) were monkeypatched because `GEMINI_API_KEY` is not configured in local `.env`.

## 3. Local 50-Client WebSocket Baseline & Frontend Build
- **50-Client Local WS Baseline (`tests/load_test_ws.py --spawn-local --clients 50`):** `500 / 500` frames received, `0` gaps, `0` duplicates, `min 4.16 ms`, `avg 7.52 ms`, `p95 12.07 ms`, `max 15.23 ms`.
- **Frontend Production Build (`npm run build` in `C:\Krikbuzz\frontend`):** Passed (`1669 modules transformed`, `dist/index.html` `1.12 kB`, `dist/assets/index-B4-3XG76.css` `46.77 kB`, `dist/assets/index-aYduq0xo.js` `439.93 kB` in `4.51s`).
