# AI Features & Guardrails — Krikbuzz Live

All AI integrations are centralized in `backend/app/services/ai_service.py` using the official Google Gemini SDK (`google-genai`).

## 1. Fan Chat Moderation (`POST /api/matches/{id}/chat`)
- **Pre-filter + Gemini Classifier:** Checks a high-confidence severe-abuse regex and then calls Gemini (`temperature=0.0`, 5s timeout) requesting strict JSON `{"allowed": bool, "reason": str}`.
- **Abuse Blocking (`HTTP 422`):** Rejected messages are recorded in `chat_messages` with `moderation_status="rejected"` for auditability and are **never** broadcast over `/ws` or returned by `GET /chat`.
- **Fail-Closed Safety (`HTTP 503`):** If `GEMINI_API_KEY` is missing, times out, or returns invalid output, `ModerationUnavailableError` is raised and the server returns `HTTP 503`—unmoderated messages are never silently accepted.

## 2. Asynchronous Ball Commentary
- **Never Blocks Live Scoreboard:** `apply_delivery` commits the ball with `commentary_status="pending"` and a deterministic ball-data fallback line, immediately broadcasting `type: "ball"` over `/ws`.
- **Bounded Background Execution:** `ai_service.schedule_ball_commentary` runs behind an `asyncio.Semaphore(3)` with a 4.5s timeout and prompts Gemini strictly with **that single delivery's JSON** (no career stats, weather, or prior overs).
- **Honest Status Reporting:** Only sets `status="generated"` when Gemini returns text; if Gemini fails or no API key is configured, sets `status="fallback"` with `model_name=null`.

## 3. Ask the Match (`POST /api/matches/{id}/ask`)
- **Deterministic Computation First:** `build_grounded_match_facts` aggregates exact scores, overs, run rates, batting/bowling cards, top scorer, leading wicket-taker, boundaries, and extras directly from stored `balls` and `innings`.
- **Strict Grounding & Refusal:** Gemini is instructed to answer solely from the computed JSON and refuse missing/external topics (weather, toss, real-world players/World Cups, future predictions). If `GEMINI_API_KEY` is absent or errors, `_deterministic_grounded_answer` handles core match stats and explicitly refuses out-of-scope queries without inventing numbers.

## 4. Innings End 3-Highlight Summary (G2)
- Triggered automatically when an innings completes (`wickets == 10`, `legal_balls == max_overs * 6`, or target chased), producing 3 grounded bullet highlights stored on `innings.ai_summary`.
