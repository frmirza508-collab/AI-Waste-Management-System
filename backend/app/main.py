import asyncio
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import select

from app.core.config import settings
from app.core.security import hash_password
from app.database import Base, SessionLocal, engine
from app.models import Role, User
from app.routers import (allocation, auth, drivers, dustbins, emergencies, fill_levels, notifications, routes,
                         tasks, users, vehicles)
from app.services import simulator

log = logging.getLogger("uvicorn")


def seed_first_admin():
    """Create the first admin from .env if there is no admin yet."""
    with SessionLocal() as db:
        if db.scalar(select(User).where(User.role == Role.admin)) is None:
            db.add(User(name=settings.first_admin_name, email=settings.first_admin_email.lower(),
                        password_hash=hash_password(settings.first_admin_password), role=Role.admin))
            db.commit()
            log.info("Seeded first admin %s", settings.first_admin_email)


def simulator_step():
    with SessionLocal() as db:
        count, above = simulator.tick(db, settings.simulator_hours_per_tick)
        log.info("Simulator tick: %d bins updated, %d above threshold", count, len(above))


async def simulator_loop():
    while True:
        await asyncio.sleep(settings.simulator_interval_seconds)
        try:
            await asyncio.to_thread(simulator_step)
        except Exception:  # keep the loop alive if one tick fails
            log.exception("Simulator tick failed")


@asynccontextmanager
async def lifespan(app: FastAPI):
    Base.metadata.create_all(bind=engine)
    seed_first_admin()
    task = asyncio.create_task(simulator_loop()) if settings.simulator_autorun else None
    yield
    if task:
        task.cancel()


app = FastAPI(title="AI-Based Zero Touched Waste Management API", version="1.0.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[o.strip() for o in settings.cors_origins.split(",") if o.strip()],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

for r in (auth, users, drivers, vehicles, dustbins, fill_levels, tasks, notifications, allocation, routes,
          emergencies):
    app.include_router(r.router)


@app.get("/", tags=["Health"])
def health():
    return {"status": "ok", "app": app.title}
