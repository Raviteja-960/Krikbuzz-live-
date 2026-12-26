import asyncio
from datetime import datetime, timezone

import pytest

from app.core.config import get_settings
from app.schemas.cricket import BallEvent
from app.services.ws_manager import WebSocketHub


def _admin_headers(client):
    settings = get_settings()
    res = client.post(
        "/api/auth/login",
        json={"email": settings.admin_email, "password": settings.admin_password},
    )
    return {"Authorization": f"Bearer {res.json()['token']}"}


def _recv_ball(ws):
    while True:
        msg = ws.receive_json()
        if msg.get("type") == "ball":
            return msg


def test_websocket_live_and_reconnect_replay(client):
    headers = _admin_headers(client)

    # Generate 2 initial balls before WS connects
    r1 = client.post("/api/matches/demo/simulate", headers=headers, json={"action": "step", "runs_batter": 1})
    r2 = client.post("/api/matches/demo/simulate", headers=headers, json={"action": "step", "runs_batter": 4})
    assert r1.status_code == 200 and r2.status_code == 200

    # Connect with since=0 -> must replay seq 1, 2, then receive live seq 3
    with client.websocket_connect("/ws?matchId=demo&since=0") as ws:
        msg1 = _recv_ball(ws)
        msg2 = _recv_ball(ws)
        assert msg1["type"] == "ball" and msg1["seq"] == 1
        assert msg2["type"] == "ball" and msg2["seq"] == 2

        r3 = client.post("/api/matches/demo/simulate", headers=headers, json={"action": "step", "runs_batter": 6})
        assert r3.status_code == 200
        msg3 = _recv_ball(ws)
        assert msg3["type"] == "ball" and msg3["seq"] == 3
        assert msg3["ball"]["runs"] == 6

    # Client is disconnected; simulate balls 4 and 5 while offline
    r4 = client.post("/api/matches/demo/simulate", headers=headers, json={"action": "step", "runs_batter": 2})
    r5 = client.post("/api/matches/demo/simulate", headers=headers, json={"action": "step", "runs_batter": 0})
    assert r4.json()["ball"]["seq"] == 4
    assert r5.json()["ball"]["seq"] == 5

    # Reconnect with since=3 -> must replay 4, 5 in order before live ball 6
    with client.websocket_connect("/ws?matchId=demo&since=3") as ws:
        msg4 = _recv_ball(ws)
        msg5 = _recv_ball(ws)
        assert [msg4["seq"], msg5["seq"]] == [4, 5]

        r6 = client.post("/api/matches/demo/simulate", headers=headers, json={"action": "step", "runs_batter": 4})
        assert r6.status_code == 200
        msg6 = _recv_ball(ws)
        assert msg6["seq"] == 6


class _FakeWebSocket:
    def __init__(self):
        self.sent = []

    async def send_text(self, data: str) -> None:
        self.sent.append(data)


@pytest.mark.asyncio
async def test_ws_hub_prevents_replay_live_gap_and_duplicates():
    hub = WebSocketHub()
    fake_ws = _FakeWebSocket()
    client = hub.register_pending_client(fake_ws, "demo", since_seq=1)

    def make_ball(seq: int) -> BallEvent:
        return BallEvent(
            id=f"b-{seq}",
            match_id="demo",
            cycle_number=1,
            seq=seq,
            innings_number=1,
            over_number=1,
            ball_in_over=seq,
            batter_name="Aarav Sharma",
            non_striker_name="Rohan Kulkarni",
            bowler_name="Varun Prasanna",
            runs_batter=1,
            extra_type=None,
            extra_runs=0,
            total_runs=1,
            runs=1,
            is_legal=True,
            is_wicket=False,
            wicket_type=None,
            dismissed_player_name=None,
            score_runs=seq,
            score_wickets=0,
            score_legal_balls=seq,
            score_overs=f"0.{seq}",
            score_run_rate=6.0,
            commentary="Single taken.",
            commentary_status="pending",
            created_at=datetime.now(timezone.utc),
        )

    # Simulate live ball seq=3 and duplicate seq=2 arriving BEFORE DB replay completes
    await hub.broadcast_ball("demo", make_ball(3))
    await hub.broadcast_ball("demo", make_ball(2))

    # Now DB replay delivers historical ball seq=2
    await hub.send_replay_and_go_live(client, [make_ball(2)])

    # Live ball seq=4 arrives after replay_done=True
    await hub.broadcast_ball("demo", make_ball(4))

    import json
    seqs = [json.loads(item)["seq"] for item in fake_ws.sent]
    assert seqs == [2, 3, 4]
