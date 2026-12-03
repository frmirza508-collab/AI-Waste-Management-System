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
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, onupdate=utcnow)

    readings: Mapped[list["FillLevelReading"]] = relationship(back_populates="dustbin")


class FillLevelReading(Base):
    __tablename__ = "fill_level_readings"

    id: Mapped[int] = mapped_column(primary_key=True)
    dustbin_id: Mapped[int] = mapped_column(ForeignKey("dustbins.id"), index=True)
    fill_percentage: Mapped[float] = mapped_column(Float)
    is_simulated: Mapped[bool] = mapped_column(Boolean, default=True)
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
