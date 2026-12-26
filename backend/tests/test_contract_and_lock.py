from app.core.config import get_settings
from app.services.simulator import DemoSimulatorManager


def test_single_instance_simulator_lease_lock(test_db_session):
    TestingSessionLocal, _ = test_db_session
    worker_a = DemoSimulatorManager()
    worker_b = DemoSimulatorManager()

    with TestingSessionLocal() as db:
        assert worker_a.acquire_or_renew_lease(db) is True
        # Second worker cannot steal active lease
        assert worker_b.acquire_or_renew_lease(db) is False
        # Owner can renew
        assert worker_a.acquire_or_renew_lease(db) is True
        # Once released, worker_b can acquire
        worker_a.release_lease(db)
        assert worker_b.acquire_or_renew_lease(db) is True


def test_required_rest_contract_shapes(client):
    settings = get_settings()

    # GET /api/health
    h = client.get("/api/health")
    assert h.status_code == 200 and h.json() == {"status": "ok"}

    # POST /api/auth/signup -> {token, user}
    s = client.post(
        "/api/auth/signup",
        json={"email": "contract@example.com", "password": "ContractPass123", "name": "Contract Fan"},
    )
    assert s.status_code == 201
    s_json = s.json()
    assert set(s_json.keys()) == {"token", "user"}
    assert set(s_json["user"].keys()) == {"id", "name", "email", "role"}

    # POST /api/auth/login -> {token, user}
    l = client.post(
        "/api/auth/login",
        json={"email": "contract@example.com", "password": "ContractPass123"},
    )
    assert l.status_code == 200
    assert "token" in l.json() and "user" in l.json()

    # GET /api/matches
    m = client.get("/api/matches")
    assert m.status_code == 200
    match_ids = {x["id"] for x in m.json()["matches"]}
    assert {"demo", "intl-t20", "intl-odi", "intl-test"}.issubset(match_ids)

    # Admin simulate
    admin_login = client.post(
        "/api/auth/login",
        json={"email": settings.admin_email, "password": settings.admin_password},
    )
    admin_token = admin_login.json()["token"]
    sim = client.post(
        "/api/matches/demo/simulate",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert sim.status_code == 200

    # GET /api/matches/demo/balls?since=0
    balls = client.get("/api/matches/demo/balls?since=0")
    assert balls.status_code == 200
    assert "balls" in balls.json() and len(balls.json()["balls"]) == 1

    # GET /api/matches/demo detail includes Cricbuzz match-centre stats
    detail = client.get("/api/matches/demo")
    assert detail.status_code == 200
    d_json = detail.json()
    for key in ("extras_detail", "fall_of_wickets", "yet_to_bat", "key_stats", "over_summaries"):
        assert key in d_json

    # GET /api/matches/demo/leaderboard
    lb = client.get("/api/matches/demo/leaderboard")
    assert lb.status_code == 200 and "leaderboard" in lb.json()

    # POST /api/matches/demo/ask
    ask = client.post("/api/matches/demo/ask", json={"question": "What is the current score?"})
    assert ask.status_code == 200 and "answer" in ask.json()

    # SPA serving when frontend/dist exists
    spa = client.get("/")
    assert spa.status_code == 200
    assert "Krikbuzz Live" in spa.text

    missing_api = client.get("/api/does-not-exist")
    assert missing_api.status_code == 404
