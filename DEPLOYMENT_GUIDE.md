# Deployment Guide — Krikbuzz Live (Step-by-Step Beginner Friendly)

This guide walks you through deploying **Krikbuzz Live** using **Render** (single HTTPS + WebSocket origin for both React frontend and FastAPI backend), **PostgreSQL**, and **Google Gemini AI**.

> **Important Security Rule:** Never put your real `GEMINI_API_KEY`, `ADMIN_PASSWORD`, `JWT_SECRET`, or `DATABASE_URL` password in source code, Markdown docs, or chat. Enter them only in `.env` locally (gitignored) or inside the Render Dashboard (`Environment`).

---

## Architecture on Render (Why Single-Service Blueprint)

The repository includes [render.yaml](render.yaml), which deploys **one unified Render Web Service** (`krikbuzz-live`) plus **PostgreSQL**:
- During build, Render compiles `frontend/` (`npm ci && npm run build` → `frontend/dist`) and installs `backend/requirements.txt`.
- During runtime, FastAPI serves `/` (React PWA), `/api/*` (REST endpoints), and `/ws` (native WebSockets) on the **same `https://<your-app>.onrender.com` URL**, avoiding cross-origin WebSocket proxy issues.
- Single worker (`--workers 1`) keeps the in-memory `WebSocketHub` and `SlidingWindowRateLimiter` consistent without requiring Redis, while `ServiceLock` in PostgreSQL guards against duplicate simulators.

---

## Step 1: Push Your Code from VS Code First
Before Render can see your latest files, commit and push `main` to `https://github.com/Raviteja-960/Krikbuzz-live-` from VS Code **Source Control** (see [FINAL_HANDOVER.md](FINAL_HANDOVER.md) for the exact files to commit).

---

## Step 2: Create Your Google Gemini API Key (Private)
1. Open [Google AI Studio](https://aistudio.google.com/) and sign in with your Google account.
2. In the left sidebar, click **Get API key** → **Create API key**.
3. Copy the key (`AIza...`) into a private local note or password manager — **never commit it to Git**.
4. Model configured by default: `GEMINI_MODEL=gemini-2.5-flash` (configured in `backend/app/core/config.py` and `render.yaml`).

### How Gemini Is Used & Free-Tier Behavior
- **AI Chat Moderation (`POST /api/matches/{id}/chat`):** Runs `moderate_chat_message()` with `temperature=0.0` and a `5.0s` timeout. Blocks abuse with **HTTP 422**. If `GEMINI_API_KEY` is missing, times out, or hits free-tier rate limits (`429`), it fails closed with **HTTP 503** rather than allowing unmoderated messages.
- **AI Ball Commentary (Async):** Background worker (`Semaphore(3)`, `4.5s` timeout) calls Gemini on `demo` deliveries (and any match with open WS viewers) strictly from that ball's JSON. If Gemini is throttled/unavailable, deliveries save with `commentary_status="fallback"` so the scoreboard and WebSocket broadcast **never stall**.
- **Ask the Match (`POST /api/matches/{id}/ask`):** Queries PostgreSQL deterministically first (`build_grounded_match_facts`), then uses Gemini (`8.0s` timeout, `temperature=0.1`) to format concise answers strictly from those stored numbers, refusing missing/external topics. Falls back to `_deterministic_grounded_answer` if Gemini fails.

---

## Step 3: Create or Open Your Render Account & Connect GitHub
1. Open [https://dashboard.render.com](https://dashboard.render.com).
2. Click **Get Started for Free** (or **Sign In**).
3. Choose **GitHub** as your sign-in method and authorize Render to access **`Raviteja-960`** repositories (choose **All repositories** or select **`Raviteja-960/Krikbuzz-live-`**).

---

## Step 4: Deploy via Render Blueprint (`render.yaml`)
1. From the Render Dashboard top-right header, click **+ New** → **Blueprint**.
2. Find **`Raviteja-960/Krikbuzz-live-`** in the list and click **Connect**.
3. Confirm:
   - **Blueprint Name:** `krikbuzz-live` (or your choice)
   - **Branch:** `main`
   - Render automatically detects `/render.yaml` at the root of the repository.
4. Render prompts you for the `sync: false` environment values defined in `render.yaml`:
   - **`ADMIN_PASSWORD`**: Enter a strong private password for `admin@krikbuzz.live` (do not use `"Admin@Krikbuzz2026!"` in production).
   - **`GEMINI_API_KEY`**: Paste the private key you created in Step 2.
5. Click **Apply** (or **Deploy Blueprint**).
6. Render creates two resources automatically:
   - Web Service: `krikbuzz-live` (`runtime: python`, `plan: free`, `healthCheckPath: /api/health`)
   - Database: `krikbuzz-postgres` (`plan: free`)

---

## Step 5: Important PostgreSQL Persistence Choice (31 Jan 2027 Requirement)
> **Critical Warning About Render Free PostgreSQL:**
> Render's `plan: free` PostgreSQL database created by `render.yaml` **expires 30 days after creation** (~25 January 2027 if created on 26 December 2026). Because competition rules require the live URL to stay working through **31 January 2027**, you have two options:
> - **Quick Start (Blueprint Default):** Use `krikbuzz-postgres` (`fromDatabase` in `render.yaml`) immediately for initial testing, then switch `DATABASE_URL` before 25 Jan 2027.
> - **Persistent Free PostgreSQL (Recommended):** Create a free database on **[Neon](https://console.neon.tech)**:
>   1. Sign in to `console.neon.tech` → **New Project** (`krikbuzz-live`) → **Create project**.
>   2. Copy the **Connection String** (`postgresql://user:pass@ep-....neon.tech/neondb?sslmode=require`).
>   3. In Render Dashboard → **krikbuzz-live** → **Environment** tab → click **Edit** on `DATABASE_URL` → replace the value with your Neon connection string → **Save Changes** → **Manual Deploy** → **Deploy latest commit**.
>   *(Note: `backend/app/core/config.py` automatically converts `postgres://` and `postgresql://` into `postgresql+psycopg://` for SQLAlchemy 2 + psycopg v3.)*

---

## Step 6: Complete Environment Variables Reference

| Variable | Required? | Auto-Generated / Default | Where & What to Set |
| :--- | :---: | :--- | :--- |
| `ENVIRONMENT` | Yes | `production` (in `render.yaml`) | Set by Blueprint; enables strict production `JWT_SECRET` & `ADMIN_PASSWORD` checks. |
| `PYTHON_VERSION` | Yes | `3.13.9` (in `render.yaml`) | Matches local tested Python runtime. |
| `DATABASE_URL` | Yes | Auto-linked from `krikbuzz-postgres` | Override with Neon `postgresql://...?sslmode=require` for multi-month persistence. |
| `JWT_SECRET` | Yes | **Auto-generated** (`generateValue: true`) | Leave auto-generated 32+ char secret on Render. |
| `ADMIN_EMAIL` | Yes | `admin@krikbuzz.live` | Change only if you want a different admin login email. |
| `ADMIN_PASSWORD` | **Yes (Manual)** | Prompted (`sync: false`) | **Enter a strong password in Render Dashboard** (seeded on first boot into `users`). |
| `GEMINI_API_KEY` | **Yes (Manual)** | Prompted (`sync: false`) | **Paste your Google AI Studio key in Render Dashboard.** |
| `GEMINI_MODEL` | Yes | `gemini-2.5-flash` | Keep `gemini-2.5-flash` (or another supported Gemini model). |
| `DEMO_SIMULATOR_ENABLED` | Yes | `"true"` | Keeps `demo` and other simulated matches ticking autonomously. |
| `DEMO_BALL_INTERVAL_SECONDS` | Yes | `"2.5"` | Generates a delivery every 2.5s (satisfies `<= 3s` requirement). |
| `DEMO_MAX_OVERS` | Yes | `"5"` | `demo` IPL T20 showcase match overs per innings. |
| `CORS_ORIGINS` | Yes | `"*"` (in `render.yaml`) | Works immediately on any assigned `.onrender.com` URL; optionally restrict to `https://<your-app>.onrender.com` after first deploy. |

---

## Step 7: Build & Start Commands (Verify on Render Dashboard → Settings)
If deploying manually instead of Blueprint, configure these exact fields:
- **Build Command:**
  ```bash
  set -e
  NODE_MAJOR=$(node -v 2>/dev/null | sed 's/v//' | cut -d. -f1 || echo 0)
  if [ "${NODE_MAJOR:-0}" -lt 20 ]; then
    curl -fsSL https://nodejs.org/dist/v22.12.0/node-v22.12.0-linux-x64.tar.xz -o /tmp/node.tar.xz
    tar -xJf /tmp/node.tar.xz -C /tmp
    export PATH="/tmp/node-v22.12.0-linux-x64/bin:$PATH"
  fi
  cd frontend && npm ci && npm run build && cd ..
  pip install -r backend/requirements.txt
  ```
- **Start Command:**
  ```bash
  cd backend && alembic upgrade head && uvicorn app.main:app --host 0.0.0.0 --port $PORT --workers 1
  ```
- **Health Check Path:** `/api/health`

---

## Step 8: Checking Deployment Logs & Fixing Common Errors

### How to View Logs
1. In Render Dashboard, click your **`krikbuzz-live`** service.
2. Click **Events** → click the latest deploy → watch **Build Logs**, then **Deploy Logs**.
3. Healthy startup logs look like:
   - `Running upgrade  -> 0001_initial_schema, Initial schema for Krikbuzz Live`
   - `Seeded admin user admin@krikbuzz.live`
   - `Seeded public demo fan user fan@krikbuzz.live`
   - `Krikbuzz Live backend initialized`
   - `Simulator loop started (interval=2.50s, ...)`
   - `Uvicorn running on http://0.0.0.0:...`

### Common Errors & Fixes
| Symptom / Log Error | Cause | Exact Fix |
| :--- | :--- | :--- |
| `RuntimeError: JWT_SECRET must be set to a strong secret in production` | `JWT_SECRET` wasn't set or copied dev default | In Render **Environment**, set `JWT_SECRET` to a random 32+ character string (or click Generate) and redeploy. |
| `RuntimeError: ADMIN_PASSWORD must be configured in production` | Blank `ADMIN_PASSWORD` env var | Set `ADMIN_PASSWORD` to a strong non-empty password in Render **Environment**. |
| `npm: command not found` or `Vite requires Node >= 20` | Python build container lacks Node 20+ | Confirm `render.yaml`'s `buildCommand` block downloading `node-v22.12.0-linux-x64.tar.xz` is intact. |
| `alembic` fails connecting to Postgres (`SSL` / `connection refused`) | Incomplete external Postgres URL | Ensure Neon/Supabase URI ends with `?sslmode=require` and `DATABASE_URL` has no trailing spaces. |
| Fan chat returns **HTTP 503** (`GEMINI_API_KEY is not configured` or `service failed`) | Missing/invalid `GEMINI_API_KEY` or Gemini rate-limit throttle | Verify `GEMINI_API_KEY` in Render **Environment**, check Google AI Studio quota, and confirm outbound HTTPS is working. |
| Changing `ADMIN_PASSWORD` later didn't change login | `seed_admin_user` only inserts on first creation | Keep the password chosen on first deploy, or delete/update the row in Postgres if needed. |
| First page load after 15+ min idle takes ~30–50s | Render Free service spins down on inactivity | Expected on Render Free plan; reload once and keep tab open during demos. |
| Frontend loads API errors when deploying UI separately on Vercel | `VITE_API_BASE_URL` or `CORS_ORIGINS` unset | On Vercel set `VITE_API_BASE_URL=https://<backend>.onrender.com` and `VITE_WS_BASE_URL=wss://<backend>.onrender.com`; on Render add Vercel domain to `CORS_ORIGINS`. |

---

## Step 9: Post-Deployment Live Verification (Required Before Competition Submit)
Replace `<LIVE_URL>` with your actual Render HTTPS URL (`https://krikbuzz-live-xxxx.onrender.com`):

1. **Health Endpoint Check:**
   ```powershell
   Invoke-RestMethod -Uri "https://<LIVE_URL>/api/health"
   ```
   Expected: `status : ok` (`{"status":"ok"}`).

2. **Incognito Browser QA:**
   - Open `https://<LIVE_URL>` in an Incognito/Private window.
   - Confirm header shows `Live • #<seq>` green/red dot, scoreboard ticks every ~2.5s without page refresh, and commentary entries update from `AI Pending` → `Gemini AI` (using your live key).
   - Sign up a new fan account → submit an over prediction before the over starts → verify leaderboard updates when the over ends.
   - Send a normal chat message (appears live) and an abusive test message (must show HTTP `422` blocked notice).
   - Ask `"Who is the top scorer?"` and `"What is the weather?"` in **Ask the Match AI** (confirm real stats answer + honest refusal for weather).
   - Open `/admin` with your `ADMIN_EMAIL` / `ADMIN_PASSWORD` and confirm admin simulation works (while a regular fan receives `403`).

3. **Run 50-Client Concurrent WebSocket Load Test Against Live URL:**
   ```powershell
   cd C:\Krikbuzz\backend
   .\.venv\Scripts\python.exe tests/load_test_ws.py --url https://<LIVE_URL> --clients 50
   ```
   Confirm `clients_with_gaps == 0`, `clients_with_duplicates == 0`, and check `live_latency_ms_p95 < 1000.0`.

4. **Update Submission Docs & Submit Only After Verified:**
   - Paste your verified `https://<LIVE_URL>` into `README.md` and `SUBMISSION_DETAILS.md` (push that final doc update from VS Code if desired), then submit on AccioJob.
