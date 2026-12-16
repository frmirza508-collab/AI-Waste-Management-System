import asyncio
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import select

from app.core.config import settings
from app.core.security import hash_password
from app.database import Base, SessionLocal, add_missing_columns, engine
from app.models import Role, User
from app.routers import (allocation, auth, driver_app, drivers, dustbins, emergencies, fill_levels, notifications,
                         reports, routes, sensors, system_settings, tasks, users, vehicles)
from app.services import simulator
from app.services.system_settings import get_settings_row

log = logging.getLogger("uvicorn")


def seed_first_admin():
    """Create the first admin from .env if there is no admin yet."""
    with SessionLocal() as db:
        if db.scalar(select(User).where(User.role == Role.admin)) is None:
            db.add(User(name=settings.first_admin_name, email=settings.first_admin_email.lower(),
                        password_hash=hash_password(settings.first_admin_password), role=Role.admin))
            db.commit()
            log.info("Seeded first admin %s", settings.first_admin_email)


def simulator_step() -> int:
    """One background tick if the admin has the simulator switched on. Returns seconds to wait."""
    with SessionLocal() as db:
        cfg = get_settings_row(db)
        interval, enabled, hours = cfg.simulator_interval_seconds, cfg.simulator_enabled, cfg.simulator_hours_per_tick
        db.commit()
        if enabled:
            count, above = simulator.tick(db, hours)
            log.info("Simulator tick: %d bins updated, %d above threshold", count, len(above))
    return interval


async def simulator_loop():
    """Runs for the whole app lifetime; the on/off switch and speed live in System Settings."""
    interval = settings.simulator_interval_seconds
    while True:
        await asyncio.sleep(interval)
        try:
            interval = await asyncio.to_thread(simulator_step)
        except Exception:  # keep the loop alive if one tick fails
            log.exception("Simulator tick failed")


@asynccontextmanager
async def lifespan(app: FastAPI):
    Base.metadata.create_all(bind=engine)
    add_missing_columns()  # new columns on an existing database
    seed_first_admin()
    with SessionLocal() as db:  # make sure the settings row exists (defaults from .env)
        get_settings_row(db)
        db.commit()
    task = asyncio.create_task(simulator_loop())
    yield
    task.cancel()


app = FastAPI(title="AI-Based Zero Touched Waste Management API", version="1.0.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[o.strip() for o in settings.cors_origins.split(",") if o.strip()],
    allow_origin_regex=settings.cors_origin_regex or None,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

for r in (auth, users, driver_app, drivers,  # driver_app first: /drivers/me before /drivers/{id}
          vehicles, dustbins, fill_levels, tasks, notifications, allocation, routes,
          emergencies, reports, system_settings, sensors):
    app.include_router(r.router)


@app.get("/", tags=["Health"])
def health():
    return {"status": "ok", "app": app.title}
