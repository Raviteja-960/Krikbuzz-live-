# Project Architecture — Krikbuzz Live

## High-Level Topology

```
┌─────────────────────────────────────────────────────────────────────────┐
│                    React 19 + Vite + Tailwind PWA                       │
│  Scoreboard • Ball Feed • Predictions • Leaderboard • Chat • Ask AI     │
└───────────────┬─────────────────────────────────────────┬───────────────┘
                │ HTTPS REST (/api/*)                     │ WSS (/ws?matchId=...&since=...)
                ▼                                         ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                         FastAPI Application (app/main.py)               │
│                                                                         │
│  REST Routers: auth, health, matches, predictions, chat, ask            │
│  WS Endpoint:  /ws (ws_manager.WebSocketHub)                            │
│  Rate Limiter: SlidingWindowRateLimiter (5 msgs / 10s / user_id)        │
│                                                                         │
│  Services:                                                              │
│  ├── cricket_engine.py    (atomic scoring, legal overs, batting/bowling)│
│  ├── simulator.py         (2.5s auto demo loop + ServiceLock DB lease)  │
│  ├── ws_manager.py        (subscribe-before-query replay + fan-out)     │
│  ├── prediction_service.py(over lock, bucket scoring, atomic leaderboard│
│  └── ai_service.py        (Gemini async commentary, moderation, Q&A)    │
└───────────────┬─────────────────────────────────────────┬───────────────┘
                │ SQLAlchemy 2.0 + Alembic                │ google-genai SDK
                ▼                                         ▼
┌──────────────────────────────────┐       ┌──────────────────────────────┐
│ PostgreSQL (prod) / SQLite (dev) │       │      Google Gemini API       │
│ users, matches, innings, balls,  │       │ (Moderation, Commentary, Q&A)│
│ predictions, leaderboard, chat,  │       └──────────────────────────────┘
│ ai_commentary, service_locks     │
└──────────────────────────────────┘
```

## Key Architectural Decisions

1. **Single-Origin & Split-Origin Support (`app/main.py`)**
   - When `frontend/dist` is built, FastAPI serves static assets and SPA fallback routes directly while routing `/api/*` and `/ws` to backend handlers. This guarantees a single public URL works seamlessly for both browser users and automated REST/WS contract tests without CORS or WebSocket-proxy limitations.
   - `frontend/vercel.json` + `VITE_API_BASE_URL` / `VITE_WS_BASE_URL` also allow independent frontend deployment on Vercel when paired with a WebSocket host like Render.

2. **Monotonic Sequence Numbers Across Demo Loops (`cricket_engine.py`)**
   - The `demo` match loops indefinitely across cycles (`current_cycle = 1, 2, ...`).
   - `Match.next_seq` is **never reset** on cycle rollover—it continues incrementing monotonically (`1, 2, ..., 60, 61, ...`). This prevents `?since=<seq>` replay and WebSocket sequence-monotonicity checks from breaking when a match restarts.

3. **Non-Blocking Event Loop & Offloaded DB Calls (`api/ws.py`, `simulator.py`)**
   - Blocking SQLAlchemy queries during WebSocket replay (`load_missed_balls`) and simulator ticks (`apply_delivery`) run via `asyncio.to_thread(...)` so 50+ concurrent WebSocket handshakes never stall on DB I/O.

4. **Single-Active Simulator DB Lease (`ServiceLock` in `simulator.py`)**
   - Even if multiple workers start, `DemoSimulatorManager` acquires a time-bounded DB row lease (`lock_name="demo_simulator"`), preventing duplicate ball generation.

5. **Non-Blocking AI Commentary vs. Fail-Closed Moderation**
   - Ball persistence and `/ws` broadcast never wait on Gemini (`commentary_status="pending"` initially, asynchronously updated to `"generated"` or `"fallback"`).
   - Fan chat moderation is **fail-closed**: if `GEMINI_API_KEY` is missing, times out, or errors, chat returns `HTTP 503` rather than letting unmoderated text through; abusive text returns `HTTP 422`.
