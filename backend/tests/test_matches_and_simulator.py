from app.core.config import get_settings


def _auth_header(token: str) -> dict:
    return {"Authorization": f"Bearer {token}"}


def test_matches_balls_since_and_admin_simulate_roles(client):
    settings = get_settings()

    # 1. List matches includes 'demo'
    matches_res = client.get("/api/matches")
    assert matches_res.status_code == 200
    matches = matches_res.json()["matches"]
    assert any(m["id"] == "demo" for m in matches)

    # 2. Signup fan user
    fan_res = client.post(
        "/api/auth/signup",
        json={"email": "fan_sim@example.com", "password": "FanPassword123", "name": "Fan Sim"},
    )
    fan_token = fan_res.json()["token"]

    # 3. Unauthenticated and fan calls to /simulate MUST be rejected
    unauth_sim = client.post("/api/matches/demo/simulate")
    assert unauth_sim.status_code == 401

    fan_sim = client.post("/api/matches/demo/simulate", headers=_auth_header(fan_token))
    assert fan_sim.status_code == 403

    # 4. Login admin and simulate 3 balls
    admin_res = client.post(
        "/api/auth/login",
        json={"email": settings.admin_email, "password": settings.admin_password},
    )
    admin_token = admin_res.json()["token"]

    b1 = client.post("/api/matches/demo/simulate", headers=_auth_header(admin_token))
    assert b1.status_code == 200
    assert b1.json()["ball"]["seq"] == 1

    b2 = client.post(
        "/api/matches/demo/simulate",
        headers=_auth_header(admin_token),
        json={"action": "step", "runs_batter": 4},
    )
    assert b2.status_code == 200
    assert b2.json()["ball"]["seq"] == 2
    assert b2.json()["ball"]["runs_batter"] == 4

    b3 = client.post(
        "/api/matches/demo/simulate",
        headers=_auth_header(admin_token),
        json={"action": "step", "extra_type": "wide", "extra_runs": 1},
    )
    assert b3.status_code == 200
    assert b3.json()["ball"]["seq"] == 3
    assert b3.json()["ball"]["is_legal"] is False

    # 5. GET /api/matches/demo/balls?since=1 returns seq 2 and 3 in ascending order
    since_res = client.get("/api/matches/demo/balls?since=1")
    assert since_res.status_code == 200
    balls = since_res.json()["balls"]
    assert [b["seq"] for b in balls] == [2, 3]
