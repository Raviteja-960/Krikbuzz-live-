# System Architecture — Krikbuzz Live

## System Architecture Diagram

```
┌─────────────────────────────────────────────────────────────────────────┐
│                    React 19 + Vite + Tailwind PWA                       │
│   Cricbuzz Classic & Dark Theme • Live Match Carousel • 4/6/W Alerts    │
│   Scoreboard • Ball Feed • Predictions • Leaderboard • Chat • Ask AI    │
└───────────────┬─────────────────────────────────────────┬───────────────┘
                │ HTTPS REST (/api/*)                     │ WSS (/ws?matchId=...&since=...)
                ▼                                         ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                         FastAPI Application (app/main.py)               │
│                                                                         │
│  REST Routers: health, auth, matches, predictions, chat, ask            │
│  WS Endpoint:  /ws (WebSocketHub — subscribe-before-query replay)       │
│  Rate Limiter: SlidingWindowRateLimiter (5 msgs / 10s / user_id)        │
│                                                                         │
│  Core Services:                                                         │
│  ├── cricket_engine.py     (legal balls, overs, CRR, FoW, Key Stats)    │
│  ├── simulator.py          (2.5s auto loop + ServiceLock DB lease)      │
│  ├── ws_manager.py         (lossless replay + <20ms 50-client fan-out)  │
│  ├── prediction_service.py (over lock, bucket score, atomic leaderboard)│
│  └── ai_service.py         (Gemini async commentary, moderation, Q&A)   │
└───────────────┬─────────────────────────────────────────┬───────────────┘
                │ SQLAlchemy 2.0 + Alembic                │ google-genai SDK
                ▼                                         ▼
┌──────────────────────────────────┐       ┌──────────────────────────────┐
│ PostgreSQL (prod) / SQLite (dev) │       │      Google Gemini API       │
│ users, teams, players, matches,  │       │ (Moderation, Commentary, Q&A)│
│ innings, balls, predictions,     │       └──────────────────────────────┘
│ leaderboard, chat, ai_commentary,│
│ service_locks                    │
└──────────────────────────────────┘
```

## Frontend / Backend Flow
1. **Initial Hydration:** Browser loads `MatchContext`, calling `GET /api/matches`, `GET /api/matches/{id}`, `GET /api/matches/{id}/leaderboard`, and `GET /api/matches/{id}/chat`, saving a local offline PWA snapshot in `localStorage`.
2. **Real-Time Stream:** Client opens `/ws?matchId={id}&since={lastSeq}` to receive any missed balls in ascending `seq` order followed seamlessly by live deliveries, AI commentary updates, leaderboard updates, and approved chat frames.
3. **Single-Origin Production Serving:** `app/main.py` mounts `frontend/dist` when present so a single Render deployment serves UI, REST APIs, and native WebSockets from the same HTTPS/WSS origin (while `frontend/vercel.json` also supports split Vercel + Render deployment).

## WebSocket Replay & Race Prevention
To prevent dropping live balls emitted while querying historical missed balls (`seq > since`):
1. `register_pending_client` joins the match room with `replay_done = False` **before** querying the DB.
2. Any live ball emitted during the DB read is queued into `client.pending_balls`.
3. `load_missed_balls` runs off the event loop (`asyncio.to_thread`).
4. `send_replay_and_go_live` flushes DB rows, drains and deduplicates `client.pending_balls` in a loop, and flips `replay_done = True` atomically without yielding between empty-buffer check and transition.

## AI Workflow
- **Chat Moderation (`POST /chat`):** Checks per-user sliding-window rate limit (`429`) → runs severe-abuse filter + Gemini JSON moderation (`422` if abusive). Fails closed (`503`) if Gemini is unavailable or times out.
- **Ball Commentary (Async):** Ball commits immediately with `status="pending"` and broadcasts over `/ws`. Background worker (`Semaphore(3)`) calls Gemini using only that ball's JSON and updates DB/clients to `"generated"` or `"fallback"`.
- **Ask the Match (`POST /ask`):** Deterministic Python/SQL queries compute exact scorecard & player stats first; Gemini formats an answer solely from that JSON and explicitly refuses out-of-scope or missing questions.

## Trade-offs & Limitations
- **Single-Instance WS vs Redis Pub/Sub:** By design (keeping infrastructure lightweight without mandatory Redis), `WebSocketHub` broadcasts in-memory inside one Uvicorn worker (`--workers 1`), while `ServiceLock` prevents duplicate simulators if scaled. Scaling beyond 1 WS instance requires adding a Redis pub/sub broadcaster (`G1`).
- **In-Memory Rate Limiter:** `SlidingWindowRateLimiter` protects a single backend instance across all connections by `user_id`; multi-instance deployments should swap in Redis-backed sliding windows.
- **Free Hosting Sleep Behavior:** Free-tier hosts such as Render Free sleep after ~15 minutes of HTTP/WS inactivity, incurring a ~30–50s cold start unless upgraded or kept warm.
