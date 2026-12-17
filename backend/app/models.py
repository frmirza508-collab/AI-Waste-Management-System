import enum
from datetime import date, datetime, timezone

from sqlalchemy import (Boolean, Date, DateTime, Enum, Float, ForeignKey, Integer,
                        String, Text)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc).replace(tzinfo=None)


class Role(str, enum.Enum):
    admin = "admin"
    driver = "driver"


class AccountStatus(str, enum.Enum):
    active = "active"
    suspended = "suspended"
    pending = "pending"  # driver registered in the app, waiting for admin approval


class Availability(str, enum.Enum):
    available = "available"
    unavailable = "unavailable"
    busy = "busy"


class DustbinStatus(str, enum.Enum):
    active = "active"
    inactive = "inactive"


def _enum(e):
    return Enum(e, native_enum=False, length=20)


class User(Base):
    """Login account. Admin and Driver are roles of the User class in the class diagram."""
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(100))
    email: Mapped[str] = mapped_column(String(150), unique=True, index=True)
    phone: Mapped[str | None] = mapped_column(String(30))
    password_hash: Mapped[str] = mapped_column(String(100))
    role: Mapped[Role] = mapped_column(_enum(Role))
    status: Mapped[AccountStatus] = mapped_column(_enum(AccountStatus), default=AccountStatus.active)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)

    driver_profile: Mapped["Driver | None"] = relationship(back_populates="user")


class Vehicle(Base):
    __tablename__ = "vehicles"

    id: Mapped[int] = mapped_column(primary_key=True)
    plate_number: Mapped[str] = mapped_column(String(30), unique=True)
    vehicle_type: Mapped[str] = mapped_column(String(50), default="Truck")
    capacity_kg: Mapped[float] = mapped_column(Float, default=1000)
    status: Mapped[str] = mapped_column(String(20), default="active")


class Driver(Base):
    """Driver profile (DR-06). The login account (AM-02) is linked through user_id."""
    __tablename__ = "drivers"

    id: Mapped[int] = mapped_column(primary_key=True)
    code: Mapped[str | None] = mapped_column(String(20), unique=True)  # DRV-001
    name: Mapped[str] = mapped_column(String(100))
    phone: Mapped[str | None] = mapped_column(String(30))
    license_no: Mapped[str | None] = mapped_column(String(50))
    joining_date: Mapped[date | None] = mapped_column(Date)
    availability: Mapped[Availability] = mapped_column(_enum(Availability), default=Availability.available)
    completion_rate: Mapped[float] = mapped_column(Float, default=1.0)
    current_workload: Mapped[int] = mapped_column(Integer, default=0)
    last_latitude: Mapped[float | None] = mapped_column(Float)
    last_longitude: Mapped[float | None] = mapped_column(Float)
    last_location_at: Mapped[datetime | None] = mapped_column(DateTime)  # when the phone last sent its GPS
    vehicle_id: Mapped[int | None] = mapped_column(ForeignKey("vehicles.id"))
    user_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"), unique=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)

    user: Mapped[User | None] = relationship(back_populates="driver_profile")
    vehicle: Mapped[Vehicle | None] = relationship()


class Dustbin(Base):
    __tablename__ = "dustbins"

    id: Mapped[int] = mapped_column(primary_key=True)
    code: Mapped[str] = mapped_column(String(30), unique=True, index=True)  # DB-0101
    location: Mapped[str] = mapped_column(String(200))
    latitude: Mapped[float | None] = mapped_column(Float)
    longitude: Mapped[float | None] = mapped_column(Float)
    capacity_litres: Mapped[float] = mapped_column(Float, default=120)
    waste_type: Mapped[str] = mapped_column(String(50), default="General waste")
    status: Mapped[DustbinStatus] = mapped_column(_enum(DustbinStatus), default=DustbinStatus.active)
    fill_percentage: Mapped[float] = mapped_column(Float, default=0)
    accumulation_rate: Mapped[float] = mapped_column(Float, default=2.0)  # % per simulated hour
    area_type: Mapped[str | None] = mapped_column(String(30), default="residential")  # used by the fill forecast
    # set when a sensor device (fill sensor + GPS module) registered this bin; such bins get real readings only
    device_id: Mapped[str | None] = mapped_column(String(64), unique=True, index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, onupdate=utcnow)

    readings: Mapped[list["FillLevelReading"]] = relationship(back_populates="dustbin")


class FillLevelReading(Base):
    __tablename__ = "fill_level_readings"

    id: Mapped[int] = mapped_column(primary_key=True)
    dustbin_id: Mapped[int] = mapped_column(ForeignKey("dustbins.id"), index=True)
    fill_percentage: Mapped[float] = mapped_column(Float)
    is_simulated: Mapped[bool] = mapped_column(Boolean, default=True)
    # extra sensor values (simulated, or sent by a real device to POST /sensors/readings)
    distance_cm: Mapped[float | None] = mapped_column(Float)
    weight_kg: Mapped[float | None] = mapped_column(Float)
    temperature_c: Mapped[float | None] = mapped_column(Float)
    humidity_pct: Mapped[float | None] = mapped_column(Float)
    gas_ppm: Mapped[float | None] = mapped_column(Float)
    battery_pct: Mapped[float | None] = mapped_column(Float)
    recorded_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)

    dustbin: Mapped[Dustbin] = relationship(back_populates="readings")


class RevokedToken(Base):
    """Access tokens that were logged out (AM-04)."""
    __tablename__ = "revoked_tokens"

    jti: Mapped[str] = mapped_column(String(64), primary_key=True)
    revoked_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)


class PasswordResetToken(Base):
    __tablename__ = "password_reset_tokens"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    token_hash: Mapped[str] = mapped_column(String(64), unique=True)
    expires_at: Mapped[datetime] = mapped_column(DateTime)
    used: Mapped[bool] = mapped_column(Boolean, default=False)


# ---------- Phase 2: collection tasks and alerts ----------
class TaskStatus(str, enum.Enum):
    pending = "pending"          # created, no driver yet
    assigned = "assigned"        # admin confirmed a driver
    in_progress = "in_progress"  # driver started
    completed = "completed"
    cancelled = "cancelled"


OPEN_TASK_STATUSES = (TaskStatus.pending, TaskStatus.assigned, TaskStatus.in_progress)


class TaskPriority(str, enum.Enum):
    low = "low"
    medium = "medium"
    high = "high"


class CollectionTask(Base):
    __tablename__ = "collection_tasks"

    id: Mapped[int] = mapped_column(primary_key=True)
    dustbin_id: Mapped[int] = mapped_column(ForeignKey("dustbins.id"), index=True)
    driver_id: Mapped[int | None] = mapped_column(ForeignKey("drivers.id"), index=True)
    status: Mapped[TaskStatus] = mapped_column(_enum(TaskStatus), default=TaskStatus.pending)
    priority: Mapped[TaskPriority] = mapped_column(_enum(TaskPriority), default=TaskPriority.medium)
    fill_at_creation: Mapped[float] = mapped_column(Float, default=0)
    auto_created: Mapped[bool] = mapped_column(Boolean, default=True)
    notes: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)
    assigned_at: Mapped[datetime | None] = mapped_column(DateTime)
    started_at: Mapped[datetime | None] = mapped_column(DateTime)
    completed_at: Mapped[datetime | None] = mapped_column(DateTime)
    cancelled_at: Mapped[datetime | None] = mapped_column(DateTime)

    dustbin: Mapped[Dustbin] = relationship()
    driver: Mapped[Driver | None] = relationship()


class AlertType(str, enum.Enum):
    threshold = "threshold"
    emergency = "emergency"
    reassignment = "reassignment"
    system = "system"
    registration = "registration"  # a driver registered in the app


class Alert(Base):
    """Notification shown to the admin (threshold reached, emergency, reassignment...)."""
    __tablename__ = "alerts"

    id: Mapped[int] = mapped_column(primary_key=True)
    type: Mapped[AlertType] = mapped_column(_enum(AlertType))
    severity: Mapped[str] = mapped_column(String(20), default="info")  # info / warning / critical
    title: Mapped[str] = mapped_column(String(150))
    message: Mapped[str] = mapped_column(Text)
    dustbin_id: Mapped[int | None] = mapped_column(ForeignKey("dustbins.id"))
    task_id: Mapped[int | None] = mapped_column(ForeignKey("collection_tasks.id"))
    driver_id: Mapped[int | None] = mapped_column(ForeignKey("drivers.id"))
    emergency_id: Mapped[int | None] = mapped_column(ForeignKey("emergencies.id"))
    is_read: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)


# ---------- Phase 4: routes ----------
class Route(Base):
    """Optimised visiting order of a driver's open tasks (computed with OR-Tools)."""
    __tablename__ = "routes"

    id: Mapped[int] = mapped_column(primary_key=True)
    driver_id: Mapped[int] = mapped_column(ForeignKey("drivers.id"), index=True)
    total_distance_km: Mapped[float] = mapped_column(Float, default=0)
    distance_source: Mapped[str] = mapped_column(String(20), default="haversine")  # or google
    start_latitude: Mapped[float] = mapped_column(Float)
    start_longitude: Mapped[float] = mapped_column(Float)
    path_polyline: Mapped[str | None] = mapped_column(Text)  # Google encoded road path (only with an API key)
    duration_minutes: Mapped[float | None] = mapped_column(Float)  # Google driving time (only with an API key)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)

    driver: Mapped[Driver] = relationship()
    stops: Mapped[list["RouteStop"]] = relationship(back_populates="route", order_by="RouteStop.sequence",
                                                    cascade="all, delete-orphan")

    @property
    def path(self) -> list[list[float]]:
        """Road path as [[lat, lng], ...]; empty when there is no Google key (apps then draw straight lines)."""
        from app.services.google_maps import decode_polyline
        return decode_polyline(self.path_polyline) if self.path_polyline else []

    @property
    def google_maps_url(self) -> str | None:
        """Opens the route in Google Maps for turn-by-turn navigation (no key needed)."""
        from app.services.google_maps import navigation_url
        return navigation_url((self.start_latitude, self.start_longitude),
                              [(s.latitude, s.longitude) for s in self.stops])


class RouteStop(Base):
    __tablename__ = "route_stops"

    id: Mapped[int] = mapped_column(primary_key=True)
    route_id: Mapped[int] = mapped_column(ForeignKey("routes.id"), index=True)
    sequence: Mapped[int] = mapped_column(Integer)  # 1, 2, 3 ...
    task_id: Mapped[int] = mapped_column(ForeignKey("collection_tasks.id"))
    dustbin_id: Mapped[int] = mapped_column(ForeignKey("dustbins.id"))
    latitude: Mapped[float] = mapped_column(Float)
    longitude: Mapped[float] = mapped_column(Float)
    distance_from_prev_km: Mapped[float] = mapped_column(Float, default=0)

    route: Mapped[Route] = relationship(back_populates="stops")
    dustbin: Mapped[Dustbin] = relationship()


# ---------- Phase 5: emergencies and reassignment ----------
class EmergencyType(str, enum.Enum):
    vehicle_breakdown = "vehicle_breakdown"
    heavy_traffic = "heavy_traffic"
    road_blockage = "road_blockage"
    other = "other"


class EmergencyStatus(str, enum.Enum):
    reported = "reported"
    resolved = "resolved"


class Emergency(Base):
    """Emergency reported by a driver (from the driver app, or by the admin on their behalf)."""
    __tablename__ = "emergencies"

    id: Mapped[int] = mapped_column(primary_key=True)
    driver_id: Mapped[int] = mapped_column(ForeignKey("drivers.id"), index=True)
    type: Mapped[EmergencyType] = mapped_column(_enum(EmergencyType))
    description: Mapped[str | None] = mapped_column(Text)
    latitude: Mapped[float | None] = mapped_column(Float)
    longitude: Mapped[float | None] = mapped_column(Float)
    status: Mapped[EmergencyStatus] = mapped_column(_enum(EmergencyStatus), default=EmergencyStatus.reported)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)
    resolved_at: Mapped[datetime | None] = mapped_column(DateTime)

    driver: Mapped[Driver] = relationship()


class TaskReassignment(Base):
    """History of a task moving from one driver to another (confirmed by an admin)."""
    __tablename__ = "task_reassignments"

    id: Mapped[int] = mapped_column(primary_key=True)
    task_id: Mapped[int] = mapped_column(ForeignKey("collection_tasks.id"), index=True)
    from_driver_id: Mapped[int | None] = mapped_column(ForeignKey("drivers.id"))
    to_driver_id: Mapped[int] = mapped_column(ForeignKey("drivers.id"))
    emergency_id: Mapped[int | None] = mapped_column(ForeignKey("emergencies.id"))
    reason: Mapped[str] = mapped_column(String(200))
    confirmed_by: Mapped[int | None] = mapped_column(ForeignKey("users.id"))
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)


# ---------- Phase 6: settings the admin can change ----------
class SystemSetting(Base):
    """Single row (id = 1). Defaults come from .env the first time."""
    __tablename__ = "system_settings"

    id: Mapped[int] = mapped_column(primary_key=True)
    fill_threshold: Mapped[float] = mapped_column(Float)
    simulator_enabled: Mapped[bool] = mapped_column(Boolean)
    simulator_hours_per_tick: Mapped[float] = mapped_column(Float)
    simulator_interval_seconds: Mapped[int] = mapped_column(Integer)
    depot_latitude: Mapped[float] = mapped_column(Float)
    depot_longitude: Mapped[float] = mapped_column(Float)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, onupdate=utcnow)
