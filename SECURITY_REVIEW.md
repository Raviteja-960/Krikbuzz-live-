# Security Review — Krikbuzz Live

## 1. Secret Management & Git History Audit
- **Environment-Driven Secrets:** `JWT_SECRET`, `DATABASE_URL`, `GEMINI_API_KEY`, and `ADMIN_PASSWORD` are read from environment variables via `pydantic-settings` ([config.py](backend/app/core/config.py)).
- **Production Guard ([main.py](backend/app/main.py)):** When `ENVIRONMENT=production`, startup raises `RuntimeError` if `JWT_SECRET` is left at the development default placeholder.
- **Gitignore Verification ([.gitignore](.gitignore)):** Ignores `.env`, `.env.*` (keeping `.env.example`), `*.db`, `*.db-shm`, `*.db-wal`, `.venv/`, `node_modules/`, and `frontend/dist/`.
- **Secret Scan Result:** Scanned all tracked files and full Git commit history (`git log -p -S` + `git grep` for `AIza`, `ghp_`, `sk-`, live `postgresql://` credentials) — **0 leaked secrets found**.

## 2. Authentication & Authorization
- **Password Hashing ([security.py](backend/app/core/security.py)):** Uses `bcrypt.hashpw` with random salt (`rounds=12`). Passwords are capped at 72 bytes to match bcrypt's input boundary and never returned in API responses (`UserPublic` omits `password_hash`).
- **Role Enforcement ([auth.py](backend/app/api/auth.py), [deps.py](backend/app/api/deps.py)):**
  - `POST /api/auth/signup` ignores any client-supplied `role` field and strictly assigns `"fan"`.
  - Admin endpoints (`POST /api/matches/{id}/simulate`) enforce `require_admin` (`401` unauthenticated, `403` for `fan`) server-side.
- **Public Demo Accounts:** Any intentionally public demo accounts (`fan@krikbuzz.live`) use dedicated non-personal demo credentials documented in `README.md`. Production admin password must be overridden via `ADMIN_PASSWORD`.

## 3. Input Validation, Rate Limiting & AI Safety
- **Schema Validation:** All request payloads use Pydantic v2 models (`EmailStr`, length limits, literal bucket validation `"0-5" | "6-10" | "11+"`, bounded simulation parameters).
- **Rate Limiting ([rate_limiter.py](backend/app/services/rate_limiter.py)):** Fan chat enforces `5 messages / 10 seconds` keyed strictly by authenticated `user_id` so opening multiple WebSocket connections cannot bypass limits (`HTTP 429`).
- **Fail-Closed Moderation ([chat.py](backend/app/api/chat.py)):** Abusive messages return `HTTP 422` and are never broadcast; if Gemini moderation is unavailable or times out, the endpoint fails closed with `HTTP 503` instead of accepting unmoderated chat.
- **Grounded AI Prompting:** Ask the Match computes all numbers deterministically in SQL/Python before formatting with Gemini, preventing prompt-driven stat fabrication.

## 4. Network & Production Hardening
- **CORS ([main.py](backend/app/main.py)):** Configured via `CORS_ORIGINS`; automatically disables `allow_credentials` if wildcard `*` is used. In split-origin production (e.g., Vercel + Render), restrict `CORS_ORIGINS` to your exact frontend domain.
- **Transport:** Deploy behind HTTPS + WSS TLS termination (Render / Vercel).
- **Error Handling:** API errors return structured JSON `detail` messages without exposing Python stack traces to clients.
