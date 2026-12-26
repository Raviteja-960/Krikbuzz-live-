import asyncio
import uuid
from datetime import datetime, timedelta, timezone
from typing import Awaitable, Callable, List, Optional
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.database import SessionLocal
from app.core.logging import logger
from app.models import Match, ServiceLock
from app.services.cricket_engine import DeliveryOutcome, DeliveryResult, apply_delivery, reset_match_cycle


DeliveryCallback = Callable[[str, DeliveryResult], Awaitable[None]]


def _ensure_utc(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


class DemoSimulatorManager:
    """
    Autonomous background simulator for the 'demo' match.
    Uses a DB lease lock (ServiceLock) so multiple worker processes do not
    emit duplicate balls simultaneously.
    """

    LOCK_NAME = "demo_simulator"
    LEASE_TTL_SECONDS = 12

    def __init__(self) -> None:
        self.instance_id = str(uuid.uuid4())
        self._task: Optional[asyncio.Task] = None
        self._stop_event = asyncio.Event()
        self._step_lock = asyncio.Lock()
        self._callbacks: List[DeliveryCallback] = []

    def register_callback(self, cb: DeliveryCallback) -> None:
        if cb not in self._callbacks:
            self._callbacks.append(cb)

    def acquire_or_renew_lease(self, db: Session) -> bool:
        """Acquire or renew the single-active-simulator DB lease."""
        now = datetime.now(timezone.utc)
        expires = now + timedelta(seconds=self.LEASE_TTL_SECONDS)
        lock = db.get(ServiceLock, self.LOCK_NAME)
        if lock is None:
            db.add(ServiceLock(lock_name=self.LOCK_NAME, owner_id=self.instance_id, expires_at=expires))
            try:
                db.commit()
                return True
            except IntegrityError:
                db.rollback()
                return False

        if lock.owner_id == self.instance_id or _ensure_utc(lock.expires_at) <= now:
            lock.owner_id = self.instance_id
            lock.expires_at = expires
            db.commit()
            return True

        return False

    def release_lease(self, db: Session) -> None:
        lock = db.get(ServiceLock, self.LOCK_NAME)
        if lock and lock.owner_id == self.instance_id:
            db.delete(lock)
            db.commit()

    def _emit_delivery_sync(
        self,
        match_id: str,
        outcome: Optional[DeliveryOutcome] = None,
        session_factory=None,
    ) -> DeliveryResult:
        factory = session_factory or SessionLocal
        with factory() as db:
            return apply_delivery(db, match_id=match_id, outcome=outcome)

    def _reset_cycle_sync(self, match_id: str, session_factory=None) -> Match:
        factory = session_factory or SessionLocal
        with factory() as db:
            return reset_match_cycle(db, match_id=match_id)

    def _active_simulated_match_ids_sync(self) -> List[str]:
        with SessionLocal() as db:
            if not self.acquire_or_renew_lease(db):
                return []
            ids = list(
                db.scalars(
                    select(Match.id).where(Match.simulator_running.is_(True))
                )
            )
            # Always keep 'demo' first
            ids.sort(key=lambda mid: (0 if mid == "demo" else 1, mid))
            return ids

    async def emit_delivery(
        self,
        match_id: str,
        outcome: Optional[DeliveryOutcome] = None,
        session_factory=None,
    ) -> DeliveryResult:
        """Generate/apply one delivery safely off the event loop and notify registered hooks."""
        async with self._step_lock:
            result = await asyncio.to_thread(self._emit_delivery_sync, match_id, outcome, session_factory)
            await self.notify_callbacks(match_id, result)
            return result

    async def reset_cycle(self, match_id: str, session_factory=None) -> Match:
        async with self._step_lock:
            return await asyncio.to_thread(self._reset_cycle_sync, match_id, session_factory)

    async def notify_callbacks(self, match_id: str, result: DeliveryResult) -> None:
        for cb in list(self._callbacks):
            try:
                await cb(match_id, result)
            except Exception as exc:
                logger.exception("Simulator callback failed for match %s: %s", match_id, exc)

    async def _run_loop(self) -> None:
        settings = get_settings()
        interval = max(0.5, min(3.0, settings.demo_ball_interval_seconds))
        logger.info("Simulator loop started (interval=%.2fs, instance=%s)", interval, self.instance_id)

        while not self._stop_event.is_set():
            try:
                active_ids = await asyncio.to_thread(self._active_simulated_match_ids_sync)
                for mid in active_ids:
                    await self.emit_delivery(mid)
            except Exception as exc:
                logger.exception("Simulator tick error: %s", exc)

            try:
                await asyncio.wait_for(self._stop_event.wait(), timeout=interval)
            except asyncio.TimeoutError:
                pass

    def start(self) -> None:
        settings = get_settings()
        if not settings.demo_simulator_enabled:
            logger.info("Demo simulator disabled via configuration")
            return
        if self._task is None or self._task.done():
            self._stop_event.clear()
            self._task = asyncio.create_task(self._run_loop(), name="demo-simulator-loop")

    async def stop(self) -> None:
        self._stop_event.set()
        if self._task and not self._task.done():
            self._task.cancel()
            try:
                await self._task
            except asyncio.CancelledError:
                pass
        with SessionLocal() as db:
            self.release_lease(db)
        logger.info("Demo simulator stopped (instance=%s)", self.instance_id)


simulator_manager = DemoSimulatorManager()
