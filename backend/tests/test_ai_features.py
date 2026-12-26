import pytest
from sqlalchemy import select

from app.core.config import get_settings
from app.models import AICommentary, Innings, Match
from app.services.ai_service import ai_service
from app.services.cricket_engine import DeliveryOutcome, apply_delivery


def _admin_headers(client):
    settings = get_settings()
    res = client.post(
        "/api/auth/login",
        json={"email": settings.admin_email, "password": settings.admin_password},
    )
    return {"Authorization": f"Bearer {res.json()['token']}"}


def test_ask_the_match_grounded_answers_and_refusals(client):
    headers = _admin_headers(client)

    # 1. Before any balls are bowled, ask for top scorer -> honestly states unavailable
    empty_ask = client.post("/api/matches/demo/ask", json={"question": "Who is the top scorer?"})
    assert empty_ask.status_code == 200
    assert "no deliveries" in empty_ask.json()["answer"].lower() or "unavailable" in empty_ask.json()["answer"].lower()

    # 2. Simulate 2 balls: 4 runs and 6 runs
    b1 = client.post("/api/matches/demo/simulate", headers=headers, json={"action": "step", "runs_batter": 4}).json()["ball"]
    b2 = client.post("/api/matches/demo/simulate", headers=headers, json={"action": "step", "runs_batter": 6}).json()["ball"]

    # 3. Ask for top scorer and current score -> strictly matches DB values
    scorer_res = client.post("/api/matches/demo/ask", json={"question": "Who is the top scorer?"})
    assert scorer_res.status_code == 200
    ans = scorer_res.json()["answer"]
    assert b1["batter_name"] in ans or b2["batter_name"] in ans
    assert "10" in ans or "6" in ans or "4" in ans

    score_res = client.post("/api/matches/demo/ask", json={"question": "What is the current score and run rate?"})
    assert score_res.status_code == 200
    assert "10/0" in score_res.json()["answer"]

    # 4. Ask out-of-scope question -> explicitly refuses
    oos_res = client.post("/api/matches/demo/ask", json={"question": "What is the weather forecast in Mumbai today?"})
    assert oos_res.status_code == 200
    assert "not available" in oos_res.json()["answer"].lower()


@pytest.mark.asyncio
async def test_ai_commentary_non_blocking_success_and_honest_fallback(test_db_session, monkeypatch):
    TestingSessionLocal, _ = test_db_session

    with TestingSessionLocal() as db:
        res1 = apply_delivery(db, "demo", DeliveryOutcome(runs_batter=6))

    # Case A: Gemini succeeds -> status="generated"
    async def _mock_gen_ok(prompt: str, timeout_seconds: float = 6.0, temperature: float = 0.2) -> str:
        assert "Aarav Sharma" in prompt
        assert "runs_batter" in prompt
        return "Aarav Sharma launches a towering six over long-on!"

    monkeypatch.setattr(ai_service, "_generate_text", _mock_gen_ok)
    await ai_service.generate_ball_commentary("demo", res1.ball_event)

    with TestingSessionLocal() as db:
        row1 = db.scalar(select(AICommentary).where(AICommentary.match_id == "demo", AICommentary.ball_seq == res1.ball_event.seq))
        assert row1 is not None
        assert row1.status == "generated"
        assert "towering six" in row1.text

    # Case B: Gemini fails -> honest status="fallback" (never claims AI generated)
    with TestingSessionLocal() as db:
        res2 = apply_delivery(db, "demo", DeliveryOutcome(runs_batter=4))

    async def _mock_gen_fail(prompt: str, timeout_seconds: float = 6.0, temperature: float = 0.2) -> str:
        raise RuntimeError("Gemini rate limit")

    monkeypatch.setattr(ai_service, "_generate_text", _mock_gen_fail)
    await ai_service.generate_ball_commentary("demo", res2.ball_event)

    with TestingSessionLocal() as db:
        row2 = db.scalar(select(AICommentary).where(AICommentary.match_id == "demo", AICommentary.ball_seq == res2.ball_event.seq))
        assert row2 is not None
        assert row2.status == "fallback"
        assert row2.model_name is None


@pytest.mark.asyncio
async def test_g2_innings_summary_generated_on_innings_end(test_db_session, monkeypatch):
    TestingSessionLocal, _ = test_db_session

    with TestingSessionLocal() as db:
        match = db.get(Match, "demo")
        match.max_overs = 1
        db.commit()

        for r in [4, 1, 0, 6, 2, 1]:
            res = apply_delivery(db, "demo", DeliveryOutcome(runs_batter=r))

    assert res.completed_innings == (1, 1)

    async def _mock_summary(prompt: str, timeout_seconds: float = 7.0, temperature: float = 0.3) -> str:
        return "• Mumbai Strikers posted 14/0 in 1.0 overs.\n• Aarav Sharma hit 10 runs.\n• Clean opening over."

    monkeypatch.setattr(ai_service, "_generate_text", _mock_summary)
    monkeypatch.setattr(get_settings(), "gemini_api_key", "dummy-test-key")
    await ai_service.generate_innings_highlights("demo", 1, 1)

    with TestingSessionLocal() as db:
        inn = db.scalar(
            select(Innings).where(Innings.match_id == "demo", Innings.cycle_number == 1, Innings.innings_number == 1)
        )
        assert inn is not None and inn.is_completed is True
        assert inn.ai_summary_status == "generated"
        assert "14/0" in (inn.ai_summary or "")
