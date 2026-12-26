import os
import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, event
from sqlalchemy.orm import sessionmaker

# Ensure backend root is importable
BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

os.environ.setdefault("DATABASE_URL", "sqlite:///./test_unused.db")
os.environ.setdefault("DEMO_SIMULATOR_ENABLED", "false")
os.environ.setdefault("JWT_SECRET", "test-jwt-secret-key-with-at-least-32-bytes")
os.environ.setdefault("ADMIN_EMAIL", "admin@krikbuzz.live")
os.environ.setdefault("ADMIN_PASSWORD", "AdminTestPass123!")

from app.core.database import Base, get_db  # noqa: E402
from app.main import create_app  # noqa: E402
from app.seed import seed_all  # noqa: E402
from app.services.ai_service import ai_service  # noqa: E402
from app.services.rate_limiter import chat_rate_limiter  # noqa: E402
from app.services.ws_manager import ws_hub  # noqa: E402


@pytest.fixture()
def test_db_session(tmp_path):
    db_file = tmp_path / "krikbuzz_test.db"
    engine = create_engine(
        f"sqlite:///{db_file}",
        connect_args={"check_same_thread": False},
    )

    @event.listens_for(engine, "connect")
    def _sqlite_fk(dbapi_connection, _record):
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON;")
        cursor.close()

    Base.metadata.create_all(bind=engine)
    TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine, expire_on_commit=False)

    with TestingSessionLocal() as session:
        seed_all(session)

    prev_ws_factory = ws_hub.db_session_factory
    prev_ai_factory = ai_service.db_session_factory
    ws_hub.db_session_factory = TestingSessionLocal
    ai_service.db_session_factory = TestingSessionLocal
    chat_rate_limiter.reset()

    yield TestingSessionLocal, engine

    ws_hub.db_session_factory = prev_ws_factory
    ai_service.db_session_factory = prev_ai_factory
    engine.dispose()


@pytest.fixture()
def client(test_db_session):
    TestingSessionLocal, _engine = test_db_session
    app = create_app(init_db_on_startup=False)
    app.state.db_session_factory = TestingSessionLocal

    def override_get_db():
        db = TestingSessionLocal()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as test_client:
        yield test_client
