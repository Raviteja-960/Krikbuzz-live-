from app.services.ai_service import ModerationResult, ModerationUnavailableError, ai_service


def _signup_fan(client, email: str, name: str) -> str:
    res = client.post(
        "/api/auth/signup",
        json={"email": email, "password": "FanPassword123", "name": name},
    )
    assert res.status_code == 201
    return res.json()["token"]


def test_chat_requires_auth_and_fails_closed_when_moderation_unavailable(client, monkeypatch):
    unauth = client.post("/api/matches/demo/chat", json={"text": "Hello!"})
    assert unauth.status_code == 401

    token = _signup_fan(client, "chat_failclosed@example.com", "Chat Fan")

    async def _fail_mod(_text: str):
        raise ModerationUnavailableError("AI moderation timed out")

    monkeypatch.setattr(ai_service, "moderate_chat_message", _fail_mod)

    res = client.post(
        "/api/matches/demo/chat",
        headers={"Authorization": f"Bearer {token}"},
        json={"text": "Great shot!"},
    )
    assert res.status_code == 503
    assert client.get("/api/matches/demo/chat").json()["messages"] == []


def test_chat_moderation_422_ws_broadcast_and_rate_limit_429(client, monkeypatch):
    token = _signup_fan(client, "chat_fan@example.com", "Chat Tester")
    headers = {"Authorization": f"Bearer {token}"}

    async def _mock_moderate(text: str) -> ModerationResult:
        if "toxic" in text.lower() or "idiot" in text.lower():
            return ModerationResult(allowed=False, reason="Abusive language detected", provider="gemini")
        return ModerationResult(allowed=True, reason="Clean cricket banter", provider="gemini")

    monkeypatch.setattr(ai_service, "moderate_chat_message", _mock_moderate)

    with client.websocket_connect("/ws?matchId=demo&since=0") as ws:
        # 1. Abusive message -> 422, NOT broadcast
        bad = client.post("/api/matches/demo/chat", headers=headers, json={"text": "You are an idiot"})
        assert bad.status_code == 422

        # 2. Send 5 allowed messages within 10s -> 4 more left after 1st? Wait:
        # Rate limiter runs BEFORE moderation, so the blocked call already consumed 1 of the 5 slots!
        # Let's verify: 4 more succeed (total 5 requests), then 6th request gets 429!
        for i in range(4):
            ok = client.post("/api/matches/demo/chat", headers=headers, json={"text": f"Great shot #{i+1}!"})
            assert ok.status_code == 201
            ws_msg = ws.receive_json()
            assert ws_msg["type"] == "chat"
            assert ws_msg["message"]["text"] == f"Great shot #{i+1}!"

        # 6th request within 10 seconds -> HTTP 429!
        limited = client.post("/api/matches/demo/chat", headers=headers, json={"text": "Sixth message"})
        assert limited.status_code == 429

    # Only the 4 approved messages appear in GET /chat
    history = client.get("/api/matches/demo/chat")
    assert history.status_code == 200
    assert len(history.json()["messages"]) == 4
