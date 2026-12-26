# WebSocket Engine Documentation — Krikbuzz Live

## Endpoint
`GET /ws?matchId=<id>&since=<seq>` (Native WebSocket handshake via FastAPI/Starlette)

- `matchId`: match identifier (default `"demo"`). Unknown match IDs close with code `1008`.
- `since`: non-negative integer sequence cursor (default `0`). Replays every ball with `ball.seq > since` in ascending `seq` order before live delivery begins.

## Race-Free Replay & Live Transition (`app/services/ws_manager.py`)
A common bug in real-time replay systems is querying historical balls from the DB *before* subscribing to live broadcasts, which drops events emitted during the query window.

Krikbuzz Live eliminates this gap in `WebSocketHub`:
1. `register_pending_client` adds the connection to `rooms[matchId]` with `replay_done = False` **before** querying the DB.
2. Any live ball broadcast while the DB query executes is appended to `client.pending_balls`.
3. `load_missed_balls` runs off the event loop (`asyncio.to_thread`) and fetches `Ball.seq > since`.
4. `send_replay_and_go_live` acquires `client.send_lock`, sends DB replay frames (`ball.seq > last_sent_seq`), drains and sorts `client.pending_balls` in a `while client.pending_balls:` loop, deduplicating by `last_sent_seq`, and sets `client.replay_done = True` with zero `await` between checking empty buffer and flipping live mode.
5. `broadcast_ball` serializes each ball JSON payload once and fans out concurrently via `asyncio.gather` with a 2s per-client send timeout so one stalled connection cannot delay the remaining clients.

## Outbound Event Shapes

### 1. Ball Event (Guaranteed primary contract)
```json
{
  "type": "ball",
  "matchId": "demo",
  "seq": 14,
  "ball": {
    "id": "...",
    "seq": 14,
    "innings_number": 1,
    "over_number": 3,
    "ball_in_over": 2,
    "batter_name": "Aarav Sharma",
    "bowler_name": "Varun Prasanna",
    "runs_batter": 4,
    "extra_type": null,
    "extra_runs": 0,
    "total_runs": 4,
    "runs": 4,
    "is_legal": true,
    "is_wicket": false,
    "score_runs": 26,
    "score_wickets": 1,
    "score_legal_balls": 14,
    "score_overs": "2.2",
    "score_run_rate": 11.14,
    "commentary": "...",
    "commentary_status": "pending",
    "created_at": "2026-12-26T10:15:00.123456+00:00"
  }
}
```

### 2. Async AI Commentary Update
```json
{ "type": "commentary", "matchId": "demo", "seq": 14, "commentary": "...", "status": "generated" }
```

### 3. Live Fan Chat Message (Approved Only)
```json
{ "type": "chat", "matchId": "demo", "message": { "id": "...", "user_name": "...", "text": "...", "created_at": "..." } }
```

### 4. Over-End Leaderboard Update & Innings Highlights (G2)
- `{ "type": "leaderboard", "matchId": "demo", "leaderboard": [...] }`
- `{ "type": "innings_summary", "matchId": "demo", "innings_number": 1, "summary": "...", "status": "generated" }`
