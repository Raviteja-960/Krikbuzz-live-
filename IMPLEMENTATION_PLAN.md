# Implementation Plan — Krikbuzz Live

## Lightweight Stack Rationale (Windows 11, 7.34 GiB RAM, No Docker)
- **Backend:** FastAPI + Python 3.13.9 + SQLAlchemy 2.0 + Alembic + PyJWT + bcrypt + Native FastAPI WebSockets (single primary backend, low memory footprint, runs cleanly without Docker).
- **Database:** PostgreSQL (`psycopg` v3) in production; SQLite WAL mode for local dev and isolated `pytest` runs.
- **Frontend:** React 19 + Vite + TypeScript + Tailwind CSS v4 + React Router + Axios (built into static `frontend/dist` served either single-origin by FastAPI on Render or separately on Vercel).
- **AI:** Google Gemini (`google-genai`) for fail-closed chat moderation, non-blocking async ball commentary, DB-grounded Ask the Match Q&A, and innings highlights.

## Phased Execution Plan
1. **Phase 0 — Inspection & Audit:** Inspect OS, RAM, Python/Node/Git, verify `Raviteja-960/Krikbuzz-live-` metadata, align branch `main` and `origin`, and produce `SUBMISSION_AUDIT.md` & `IMPLEMENTATION_PLAN.md`. *(Completed)*
2. **Phase 1 — Auth & Health (`M1`):** `/api/health`, `/api/auth/signup`, `/api/auth/login`, `/api/auth/me`, bcrypt hashing, server-forced `fan` role, seeded admin & safe demo fan account, production `JWT_SECRET` guard. *(Completed & Tested)*
3. **Phase 2–3 — Score Engine, Simulator & Multi-Match (`M2`):** Legal/illegal ball rules, monotonic `seq`, `demo` IPL match + `intl-t20`, `intl-odi`, `intl-test`, `ServiceLock` lease preventing duplicate workers, admin `/simulate`. *(Completed & Tested)*
4. **Phase 4 — Native WebSockets & 50-Client Load (`M3`):** `/ws?matchId=<id>&since=<seq>` subscribe-before-query lossless replay, `asyncio.to_thread` DB offload, concurrent broadcast < 1s. *(Completed & Tested: 50 clients, 9.88ms avg)*
5. **Phase 5 — Predictions & Leaderboard (`M4`):** Bucket validation (`0-5`, `6-10`, `11+`), start-of-over locking, unique constraint, atomic `10`/`3`/`0` scoring, live WS leaderboard broadcast. *(Completed & Tested)*
6. **Phase 6–7 — Fan Chat Moderation & AI Features (`M5`, `M6`):** `5/10s` per-user rate limit (`429`), fail-closed Gemini moderation (`422`/`503`), non-blocking async commentary, DB-grounded Ask the Match, G2 innings summary. *(Completed; live Gemini key test pending deployment)*
7. **Phase 8 — Cricbuzz + Dark Toggle Responsive Frontend (`M7`):** Classic Cricbuzz UI + Dark toggle, custom `/auth-bg.jpg` login/signup backdrop, `4`/`6`/`Wicket` animations, Chase RRR bar, Manhattan SVG chart, PWA & Voice Q&A. *(Completed & Browser-Verified)*
8. **Phase 9–11 — Security Scan, GitHub Push, Cloud Deployment & Live Verification:** Final secret scan, `git push -u origin main`, Render + PostgreSQL + Gemini deployment, live 50-client test, incognito smoke test. *(Secret scan & local tests done; GitHub push & Render deploy awaiting user auth/credentials)*
