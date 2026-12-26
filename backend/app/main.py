from contextlib import asynccontextmanager
from pathlib import Path
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from sqlalchemy import inspect

from app.api.ask import router as ask_router
from app.api.auth import router as auth_router
from app.api.chat import router as chat_router
from app.api.health import router as health_router
from app.api.matches import router as matches_router
from app.api.predictions import router as predictions_router
from app.api.ws import router as ws_router
from app.core.config import get_settings
from app.core.database import Base, SessionLocal, engine
from app.core.logging import logger
from app.seed import seed_all
from app.services.ai_service import ai_service
from app.services.simulator import simulator_manager
from app.services.ws_manager import ws_hub


def create_app(init_db_on_startup: bool = True) -> FastAPI:
    settings = get_settings()

    @asynccontextmanager
    async def _app_lifespan(_app: FastAPI):
        if settings.environment.lower() == "production":
            if settings.jwt_secret.startswith("dev-only-insecure-secret"):
                raise RuntimeError("JWT_SECRET must be set to a strong secret in production")
            if not settings.admin_password.strip():
                raise RuntimeError("ADMIN_PASSWORD must be configured in production")
        simulator_manager.register_callback(ws_hub.on_delivery)
        if init_db_on_startup:
            if not inspect(engine).has_table("users"):
                Base.metadata.create_all(bind=engine)
            with SessionLocal() as db:
                seed_all(db)
            simulator_manager.start()
        logger.info("Krikbuzz Live backend initialized")
        yield
        if init_db_on_startup:
            await simulator_manager.stop()
        await ai_service.drain_tasks()
        logger.info("Krikbuzz Live backend shutting down")

    app = FastAPI(
        title=settings.app_name,
        version="1.0.0",
        description="Real-time AI cricket match centre API & WebSocket engine",
        lifespan=_app_lifespan,
    )

    cors_origins = settings.cors_origin_list
    app.add_middleware(
        CORSMiddleware,
        allow_origins=cors_origins,
        allow_credentials=("*" not in cors_origins),
        allow_methods=["*"],
        allow_headers=["*"],
    )

    app.include_router(health_router)
    app.include_router(auth_router)
    app.include_router(matches_router)
    app.include_router(predictions_router)
    app.include_router(chat_router)
    app.include_router(ask_router)
    app.include_router(ws_router)

    # Optional single-origin SPA serving when frontend/dist has been built
    dist_dir = Path(__file__).resolve().parents[2] / "frontend" / "dist"
    if dist_dir.is_dir():
        assets_dir = dist_dir / "assets"
        if assets_dir.is_dir():
            app.mount("/assets", StaticFiles(directory=str(assets_dir)), name="frontend-assets")

        dist_root = dist_dir.resolve()

        @app.get("/{full_path:path}", include_in_schema=False)
        def serve_spa(full_path: str):
            if full_path.startswith("api/") or full_path == "api" or full_path.startswith("ws"):
                raise HTTPException(status_code=404, detail="Not found")
            if full_path:
                candidate = (dist_root / full_path).resolve()
                if candidate.is_relative_to(dist_root) and candidate.is_file():
                    return FileResponse(str(candidate))
            return FileResponse(str(dist_root / "index.html"))

    return app


app = create_app()
