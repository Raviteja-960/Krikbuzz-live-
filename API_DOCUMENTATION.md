# REST API Documentation — Krikbuzz Live

Base URL (local): `http://127.0.0.1:8000`
Authentication header for protected routes: `Authorization: Bearer <token>`

## Health
- `GET /api/health` → `200 OK`
  ```json
  { "status": "ok" }
  ```

## Authentication
- `POST /api/auth/signup` → `201 Created` (409 on duplicate email; always assigns `role: "fan"`)
  - Body: `{ "email": "fan@example.com", "password": "SecurePassword123", "name": "Cricket Fan" }`
  - Response: `{ "token": "<jwt>", "user": { "id": "...", "name": "...", "email": "...", "role": "fan" } }`
- `POST /api/auth/login` → `200 OK` (401 on bad credentials)
  - Body: `{ "email": "fan@example.com", "password": "SecurePassword123" }`
  - Response: `{ "token": "<jwt>", "user": { "id": "...", "name": "...", "email": "...", "role": "fan|admin" } }`
- `GET /api/auth/me` (Auth required) → `200 OK` `{ "id", "name", "email", "role" }`

## Matches & Live Feed
- `GET /api/matches` → `200 OK` `{ "matches": [ ... ] }` (includes match `id: "demo"`).
- `GET /api/matches/{id}` → `200 OK` Full `MatchDetailResponse` (`match`, `batting_card`, `bowling_card`, `recent_balls`).
- `GET /api/matches/{id}/balls?since={seq}` → `200 OK`
  - Returns `{ "balls": [ ... ] }` where every ball has `seq > since` in ascending `seq` order.
- `POST /api/matches/{id}/simulate` (**Admin only** — `401` unauthenticated, `403` for `fan`)
  - Optional body: `{ "action": "step" | "start" | "stop" | "reset", "runs_batter": 0..6, "extra_type": "wide|noball|bye|legbye", "extra_runs": 0..5, "is_wicket": bool, "wicket_type": "bowled|caught|lbw|run_out|stumped" }`. Empty body defaults to `action: "step"`.

## Predictions & Leaderboard
- `POST /api/matches/{id}/predictions` (Auth required) → `201 Created`
  - Body: `{ "innings": 1, "over": 2, "bucket": "0-5" | "6-10" | "11+" }`
  - Rejects with `409 Conflict` if the over has started/completed or if the user already predicted that `(cycle, innings, over)`.
- `GET /api/matches/{id}/predictions` (Auth required) → `200 OK` `{ "predictions": [...] }`
- `GET /api/matches/{id}/leaderboard` → `200 OK` `{ "match_id": "...", "leaderboard": [...] }`

## Fan Chat & Moderation
- `GET /api/matches/{id}/chat?limit=50` → `200 OK` `{ "messages": [...] }` (approved messages only).
- `POST /api/matches/{id}/chat` (Auth required) → `201 Created`
  - Body: `{ "text": "Great shot!" }`
  - `429 Too Many Requests`: exceeds 5 messages in 10 seconds for that `user_id`.
  - `422 Unprocessable Entity`: blocked by AI moderation (abusive/harassing/spam).
  - `503 Service Unavailable`: AI moderation unavailable or timed out (fail-closed; never silently accepted).

## Ask the Match AI
- `POST /api/matches/{id}/ask` → `200 OK`
  - Body: `{ "question": "Who is the top scorer?" }`
  - Response: `{ "answer": "...", "grounded_source": "...", "model": "..." }`
