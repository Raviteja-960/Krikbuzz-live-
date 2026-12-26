from app.core.config import get_settings
from app.services.prediction_service import score_completed_over


def _signup_fan(client, email: str, name: str) -> str:
    res = client.post(
        "/api/auth/signup",
        json={"email": email, "password": "FanPassword123", "name": name},
    )
    assert res.status_code == 201
    return res.json()["token"]


def _admin_headers(client) -> dict:
    settings = get_settings()
    res = client.post(
        "/api/auth/login",
        json={"email": settings.admin_email, "password": settings.admin_password},
    )
    return {"Authorization": f"Bearer {res.json()['token']}"}


def test_prediction_locking_duplicates_scoring_and_leaderboard(client, test_db_session):
    TestingSessionLocal, _ = test_db_session
    admin_hdrs = _admin_headers(client)

    fan_a = _signup_fan(client, "fana@example.com", "Fan Exact")
    fan_b = _signup_fan(client, "fanb@example.com", "Fan Adjacent")
    fan_c = _signup_fan(client, "fanc@example.com", "Fan Far")

    # Invalid bucket rejected
    bad_bucket = client.post(
        "/api/matches/demo/predictions",
        headers={"Authorization": f"Bearer {fan_a}"},
        json={"innings": 1, "over": 1, "bucket": "99+"},
    )
    assert bad_bucket.status_code == 422

    # Fan A predicts Over 1 before it starts
    p1 = client.post(
        "/api/matches/demo/predictions",
        headers={"Authorization": f"Bearer {fan_a}"},
        json={"innings": 1, "over": 1, "bucket": "11+"},
    )
    assert p1.status_code == 201

    # Duplicate prediction for same user + innings + over rejected
    dup = client.post(
        "/api/matches/demo/predictions",
        headers={"Authorization": f"Bearer {fan_a}"},
        json={"innings": 1, "over": 1, "bucket": "0-5"},
    )
    assert dup.status_code == 409

    # Bowl ball 1 of Over 1 -> Over 1 is now LOCKED
    sim1 = client.post(
        "/api/matches/demo/simulate",
        headers=admin_hdrs,
        json={"action": "step", "runs_batter": 1},
    )
    assert sim1.status_code == 200

    late = client.post(
        "/api/matches/demo/predictions",
        headers={"Authorization": f"Bearer {fan_b}"},
        json={"innings": 1, "over": 1, "bucket": "0-5"},
    )
    assert late.status_code == 409

    # Over 2 is still open before it starts
    # Over 2 will score 8 runs (bucket "6-10") including extras!
    p2_a = client.post(
        "/api/matches/demo/predictions",
        headers={"Authorization": f"Bearer {fan_a}"},
        json={"innings": 1, "over": 2, "bucket": "6-10"},  # exact -> 10 pts
    )
    p2_b = client.post(
        "/api/matches/demo/predictions",
        headers={"Authorization": f"Bearer {fan_b}"},
        json={"innings": 1, "over": 2, "bucket": "11+"},  # adjacent -> 3 pts
    )
    # Fan C predicts 11+ on Over 3 later, let's also have Fan C predict 0-5 on Over 2 (adjacent -> 3 pts)
    # and Fan C predict 11+ on Over 3 while Over 3 scores 2 runs (0-5 -> non-adjacent -> 0 pts)
    p2_c = client.post(
        "/api/matches/demo/predictions",
        headers={"Authorization": f"Bearer {fan_c}"},
        json={"innings": 1, "over": 2, "bucket": "0-5"},
    )
    assert p2_a.status_code == 201 and p2_b.status_code == 201 and p2_c.status_code == 201

    # Finish Over 1 (5 more legal balls with 0 runs -> Over 1 total = 1 run -> bucket "0-5", Fan A predicted "11+" -> 0 pts)
    for _ in range(5):
        client.post("/api/matches/demo/simulate", headers=admin_hdrs, json={"action": "step", "runs_batter": 0})

    # Predict Over 3 before Over 3 starts
    p3_c = client.post(
        "/api/matches/demo/predictions",
        headers={"Authorization": f"Bearer {fan_c}"},
        json={"innings": 1, "over": 3, "bucket": "11+"},
    )
    assert p3_c.status_code == 201

    # Bowl Over 2: 1 wide (1 run, illegal) + 4 runs + 1 legbye + 2 runs + 0 + 0 + 0 = 8 runs ("6-10")
    deliveries_over2 = [
        {"action": "step", "extra_type": "wide", "extra_runs": 1},
        {"action": "step", "runs_batter": 4},
        {"action": "step", "extra_type": "legbye", "extra_runs": 1},
        {"action": "step", "runs_batter": 2},
        {"action": "step", "runs_batter": 0},
        {"action": "step", "runs_batter": 0},
        {"action": "step", "runs_batter": 0},
    ]
    for d in deliveries_over2:
        res = client.post("/api/matches/demo/simulate", headers=admin_hdrs, json=d)
        assert res.status_code == 200

    # Bowl Over 3: 2 runs total ("0-5") -> Fan C predicted "11+" -> 0 pts
    for runs in [1, 1, 0, 0, 0, 0]:
        client.post("/api/matches/demo/simulate", headers=admin_hdrs, json={"action": "step", "runs_batter": runs})

    # Verify idempotent scoring (calling score_completed_over again does NOT double score)
    with TestingSessionLocal() as db:
        re_scored = score_completed_over(db, match_id="demo", cycle_number=1, innings_number=1, over_number=2)
        db.commit()
        assert re_scored == 0

    lb_res = client.get("/api/matches/demo/leaderboard")
    assert lb_res.status_code == 200
    board = lb_res.json()["leaderboard"]
    assert len(board) == 3
    assert board[0]["name"] == "Fan Exact"
    assert board[0]["total_points"] == 10
    assert board[0]["exact_hits"] == 1
    assert board[1]["total_points"] == 3
    assert board[2]["total_points"] == 3

    # Verify Fan A's personal prediction history
    my_preds = client.get("/api/matches/demo/predictions", headers={"Authorization": f"Bearer {fan_a}"})
    assert my_preds.status_code == 200
    preds = my_preds.json()["predictions"]
    assert len(preds) == 2
    assert preds[0]["over_number"] == 1 and preds[0]["points_awarded"] == 0 and preds[0]["actual_runs"] == 1
    assert preds[1]["over_number"] == 2 and preds[1]["points_awarded"] == 10 and preds[1]["actual_runs"] == 8

    # Verify Test match over > 50 works and > max_overs (90) is rejected with 400
    test_over_75 = client.post(
        "/api/matches/intl-test/predictions",
        headers={"Authorization": f"Bearer {fan_a}"},
        json={"innings": 1, "over": 75, "bucket": "6-10"},
    )
    assert test_over_75.status_code == 201
    test_over_91 = client.post(
        "/api/matches/intl-test/predictions",
        headers={"Authorization": f"Bearer {fan_a}"},
        json={"innings": 1, "over": 91, "bucket": "6-10"},
    )
    assert test_over_91.status_code == 400
