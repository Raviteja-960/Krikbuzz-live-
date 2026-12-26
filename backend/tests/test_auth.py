from sqlalchemy import select

from app.core.config import get_settings
from app.models.user import User


def test_health_endpoint(client):
    res = client.get("/api/health")
    assert res.status_code == 200
    assert res.json() == {"status": "ok"}


def test_signup_login_and_password_hashing(client, test_db_session):
    TestingSessionLocal, _ = test_db_session

    signup_res = client.post(
        "/api/auth/signup",
        json={
            "email": "FanUser@Example.com",
            "password": "SecurePassword123",
            "name": "Cricket Fan",
            "role": "admin",  # Client tries privilege escalation; server MUST ignore
        },
    )
    assert signup_res.status_code == 201
    data = signup_res.json()
    assert "token" in data and len(data["token"]) > 20
    assert data["user"]["email"] == "fanuser@example.com"
    assert data["user"]["name"] == "Cricket Fan"
    assert data["user"]["role"] == "fan"
    assert "password_hash" not in data["user"]

    # Verify bcrypt hash in DB is not plaintext
    with TestingSessionLocal() as db:
        user_row = db.scalar(select(User).where(User.email == "fanuser@example.com"))
        assert user_row is not None
        assert user_row.password_hash != "SecurePassword123"
        assert user_row.password_hash.startswith("$2")
        assert user_row.role == "fan"

    # Duplicate email rejection
    dup_res = client.post(
        "/api/auth/signup",
        json={
            "email": "fanuser@example.com",
            "password": "AnotherPassword123",
            "name": "Duplicate Fan",
        },
    )
    assert dup_res.status_code == 409

    # Login succeeds
    login_res = client.post(
        "/api/auth/login",
        json={
            "email": "fanuser@example.com",
            "password": "SecurePassword123",
        },
    )
    assert login_res.status_code == 200
    login_data = login_res.json()
    assert login_data["user"]["role"] == "fan"

    # Invalid password rejected
    bad_login = client.post(
        "/api/auth/login",
        json={
            "email": "fanuser@example.com",
            "password": "WrongPassword!",
        },
    )
    assert bad_login.status_code == 401

    # /api/auth/me works with bearer token and rejects missing/bad tokens
    me_res = client.get("/api/auth/me", headers={"Authorization": f"Bearer {login_data['token']}"})
    assert me_res.status_code == 200
    assert me_res.json()["email"] == "fanuser@example.com"

    no_auth = client.get("/api/auth/me")
    assert no_auth.status_code == 401


def test_seeded_admin_login(client):
    settings = get_settings()
    res = client.post(
        "/api/auth/login",
        json={
            "email": settings.admin_email,
            "password": settings.admin_password,
        },
    )
    assert res.status_code == 200
    assert res.json()["user"]["role"] == "admin"


def test_seeded_demo_fan_login_cannot_simulate(client):
    res = client.post(
        "/api/auth/login",
        json={"email": "fan@krikbuzz.live", "password": "FanDemo@2026!"},
    )
    assert res.status_code == 200
    data = res.json()
    assert data["user"]["role"] == "fan"

    sim = client.post(
        "/api/matches/demo/simulate",
        headers={"Authorization": f"Bearer {data['token']}"},
    )
    assert sim.status_code == 403


def test_production_startup_rejects_default_jwt_secret(monkeypatch):
    import pytest
    from app.core.config import get_settings
    from app.main import create_app

    monkeypatch.setenv("ENVIRONMENT", "production")
    monkeypatch.setenv("JWT_SECRET", "dev-only-insecure-secret-change-in-production-32bytes")
    get_settings.cache_clear()
    try:
        app = create_app(init_db_on_startup=False)
        from fastapi.testclient import TestClient

        with pytest.raises(RuntimeError, match="JWT_SECRET"):
            with TestClient(app):
                pass
    finally:
        monkeypatch.delenv("ENVIRONMENT", raising=False)
        monkeypatch.delenv("JWT_SECRET", raising=False)
        get_settings.cache_clear()
