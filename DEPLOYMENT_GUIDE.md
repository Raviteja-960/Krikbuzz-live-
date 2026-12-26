# Deployment Guide — Krikbuzz Live

## Recommended Production Setup (Single Live URL on Render + PostgreSQL)

Deploying the FastAPI server alongside the built React SPA (`frontend/dist`) on a single **Render Web Service** (using `render.yaml` at repository root) provides one public HTTPS/WSS origin (`https://your-service.onrender.com`) with:
- `/` → React PWA
- `/api/*` → FastAPI REST endpoints
- `/ws?matchId=demo&since=0` → Native FastAPI WebSockets (no serverless WS proxy drops)

### Step 1: Provision PostgreSQL & Gemini API Key
1. Create a managed PostgreSQL database (Render Postgres, Neon, or Supabase) and copy the connection string (`postgresql://...`).
2. Obtain a Google Gemini API key from Google AI Studio (`GEMINI_API_KEY`).

### Step 2: Deploy via `render.yaml` (or Manual Render Web Service)
- **Build Command:**
  ```bash
  cd frontend && npm ci && npm run build && cd .. && pip install -r backend/requirements.txt
  ```
- **Start Command:**
  ```bash
  cd backend && alembic upgrade head && uvicorn app.main:app --host 0.0.0.0 --port $PORT --workers 1
  ```
- **Required Environment Variables (Backend):**
  - `ENVIRONMENT=production`
  - `DATABASE_URL=postgresql+psycopg://USER:PASSWORD@HOST:5432/DBNAME?sslmode=require` (note: `app/core/config.py` automatically normalizes `postgres://` and `postgresql://` URLs to `postgresql+psycopg://`)
  - `JWT_SECRET=<strong-random-32+-byte-secret>`
  - `ADMIN_EMAIL=admin@krikbuzz.live`
  - `ADMIN_PASSWORD=<strong-admin-password>`
  - `GEMINI_API_KEY=<your-gemini-key>`
  - `GEMINI_MODEL=gemini-2.5-flash`
  - `DEMO_SIMULATOR_ENABLED=true`
  - `DEMO_BALL_INTERVAL_SECONDS=2.5`
  - `DEMO_MAX_OVERS=5`
  - `CORS_ORIGINS=https://your-service.onrender.com` (include your Vercel URL if deploying frontend separately)
- **Health Check Path:** `/api/health`

### Optional Split Deployment (Vercel Frontend + Render Backend)
1. Deploy `frontend/` to Vercel (`frontend/vercel.json` handles SPA routing).
2. Set Vercel environment variables:
   - `VITE_API_BASE_URL=https://your-backend.onrender.com`
   - `VITE_WS_BASE_URL=wss://your-backend.onrender.com`
3. Set `CORS_ORIGINS=https://your-frontend.vercel.app` on the Render backend.
4. Note: Submit the **backend URL** if an automated evaluator runs REST/WS contract tests directly against the submitted URL, or use the unified Render single-origin URL so one link serves both UI and API/WS.

## Post-Deployment Live Verification Checklist
1. `curl https://<LIVE_URL>/api/health` → `{"status":"ok"}`
2. Watch `https://<LIVE_URL>/` for 10 seconds to confirm continuous demo balls and Gemini commentary updates.
3. Test `POST /api/matches/demo/chat` with safe text (`201`) and abusive text (`422`) to confirm live Gemini moderation.
4. Test `POST /api/matches/demo/ask` with `"Who is the top scorer?"` and an out-of-scope question.
5. Run the 50-client live verification from local terminal:
   ```powershell
   cd C:\Krikbuzz\backend
   .\.venv\Scripts\python.exe tests/load_test_ws.py --url https://<LIVE_URL> --clients 50
   ```
