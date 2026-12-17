from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator

from app.core.config import settings
from app.core.security import check_password_strength
from app.models import (AccountStatus, AlertType, Availability, DustbinStatus, EmergencyStatus, EmergencyType,
                        Role, TaskPriority, TaskStatus)


AreaType = Literal["residential", "commercial", "market", "school", "hospital", "park"]


class ORM(BaseModel):
    model_config = ConfigDict(from_attributes=True)


class Message(BaseModel):
    message: str


# ---------- auth ----------
class LoginIn(BaseModel):
    email: EmailStr
    password: str
    interface: Literal["admin", "driver"] = "admin"  # admin dashboard or driver app


class TokenOut(BaseModel):
    access_token: str
    token_type: str = "bearer"
    role: Role
    name: str


class ChangePasswordIn(BaseModel):
    current_password: str
    new_password: str

    @field_validator("new_password")
    @classmethod
    def strong(cls, v):
        return check_password_strength(v)


class ForgotPasswordIn(BaseModel):
    email: EmailStr


class ForgotPasswordOut(BaseModel):
    message: str
    reset_token: str | None = None  # only filled when DEV_RETURN_RESET_TOKEN=true


class ResetPasswordIn(BaseModel):
    token: str
    new_password: str

    @field_validator("new_password")
    @classmethod
    def strong(cls, v):
        return check_password_strength(v)


# ---------- users ----------
class UserOut(ORM):
    id: int
    name: str
    email: str
    phone: str | None
    role: Role
    status: AccountStatus
    created_at: datetime


class AdminCreate(BaseModel):
    name: str = Field(min_length=2, max_length=100)
    email: EmailStr
    phone: str | None = None
    password: str

    @field_validator("password")
    @classmethod
    def strong(cls, v):
        return check_password_strength(v)


class DriverAccountCreate(BaseModel):
    driver_id: int  # id of an existing driver profile
    email: EmailStr
    password: str

    @field_validator("password")
    @classmethod
    def strong(cls, v):
        return check_password_strength(v)


class AdminPasswordReset(BaseModel):
    new_password: str

    @field_validator("new_password")
    @classmethod
    def strong(cls, v):
        return check_password_strength(v)


class DriverRegisterIn(BaseModel):
    """Self-registration from the driver app. The account stays pending until an admin approves it."""
    name: str = Field(min_length=2, max_length=100)
    email: EmailStr
    password: str
    phone: str | None = Field(default=None, max_length=30)
    license_no: str | None = Field(default=None, max_length=50)

    @field_validator("password")
    @classmethod
    def strong(cls, v):
        return check_password_strength(v)


class StatusUpdate(BaseModel):
    status: AccountStatus


class ProfileUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=100)
    email: EmailStr | None = None
    phone: str | None = None


# ---------- vehicles ----------
class VehicleCreate(BaseModel):
    plate_number: str = Field(min_length=3, max_length=30)
    vehicle_type: str = "Truck"
    capacity_kg: float = Field(default=1000, gt=0)


class VehicleUpdate(BaseModel):
    plate_number: str | None = None
    vehicle_type: str | None = None
    capacity_kg: float | None = Field(default=None, gt=0)
    status: str | None = None


class VehicleOut(ORM):
    id: int
    plate_number: str
    vehicle_type: str
    capacity_kg: float
    status: str


# ---------- drivers ----------
class DriverCreate(BaseModel):
    name: str = Field(min_length=2, max_length=100)
    phone: str | None = None
    license_no: str | None = None
    joining_date: date | None = None
    vehicle_id: int | None = None
    last_latitude: float | None = Field(default=None, ge=-90, le=90)
    last_longitude: float | None = Field(default=None, ge=-180, le=180)


class DriverUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=100)
    phone: str | None = None
    license_no: str | None = None
    joining_date: date | None = None
    vehicle_id: int | None = None
    last_latitude: float | None = Field(default=None, ge=-90, le=90)
    last_longitude: float | None = Field(default=None, ge=-180, le=180)


class AvailabilityUpdate(BaseModel):
    availability: Availability


class DriverOut(ORM):
    id: int
    code: str | None
    name: str
    phone: str | None
    license_no: str | None
    joining_date: date | None
    availability: Availability
    completion_rate: float
    current_workload: int
    last_latitude: float | None
    last_longitude: float | None
    last_location_at: datetime | None = None
    vehicle_id: int | None
    user_id: int | None
    vehicle: VehicleOut | None = None


# ---------- dustbins ----------
class DustbinCreate(BaseModel):
    code: str = Field(min_length=2, max_length=30)
    location: str = Field(min_length=2, max_length=200)
    latitude: float | None = Field(default=None, ge=-90, le=90)
    longitude: float | None = Field(default=None, ge=-180, le=180)
    capacity_litres: float = Field(default=120, gt=0)
    waste_type: str = "General waste"
    accumulation_rate: float = Field(default=2.0, ge=0, le=100)  # percent per simulated hour
    area_type: AreaType = "residential"


class DustbinUpdate(BaseModel):
    location: str | None = Field(default=None, min_length=2, max_length=200)
    latitude: float | None = Field(default=None, ge=-90, le=90)
    longitude: float | None = Field(default=None, ge=-180, le=180)
    capacity_litres: float | None = Field(default=None, gt=0)
    waste_type: str | None = None
    accumulation_rate: float | None = Field(default=None, ge=0, le=100)
    area_type: AreaType | None = None


class DustbinOut(ORM):
    id: int
    code: str
    location: str
    latitude: float | None
    longitude: float | None
    capacity_litres: float
    waste_type: str
    status: DustbinStatus
    fill_percentage: float
    accumulation_rate: float
    area_type: str | None = None
    device_id: str | None = None  # set for bins registered by a sensor device
    created_at: datetime
    needs_collection: bool = False  # filled in by the router using the current threshold


class FillLevelSet(BaseModel):
    fill_percentage: float = Field(ge=0, le=100)


class ReadingOut(ORM):
    id: int
    dustbin_id: int
    fill_percentage: float
    is_simulated: bool
    recorded_at: datetime
    distance_cm: float | None = None
    weight_kg: float | None = None
    temperature_c: float | None = None
    humidity_pct: float | None = None
    gas_ppm: float | None = None
    battery_pct: float | None = None


DEVICE_ID = r"^[A-Za-z0-9_.:-]{3,64}$"


class SensorRegisterIn(BaseModel):
    """Sent by a smart-bin device when it boots: its own id and where its GPS module says it is."""
    device_id: str = Field(pattern=DEVICE_ID)
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)
    location: str | None = Field(default=None, max_length=200)  # optional label; the admin can edit it later
    capacity_litres: float | None = Field(default=None, gt=0)
    waste_type: str | None = None


class SensorRegisterOut(BaseModel):
    dustbin_id: int
    code: str
    created: bool  # True the first time this device was seen


class SensorReadingIn(BaseModel):
    """Sent by a smart-bin device. Identify the bin by device_id (preferred) or dustbin_code.
    Give fill_percentage, or distance_cm from the ultrasonic sensor. latitude/longitude from the GPS module
    register an unknown device as a new dustbin and keep a known bin's position up to date."""
    dustbin_code: str | None = None
    device_id: str | None = Field(default=None, pattern=DEVICE_ID)
    latitude: float | None = Field(default=None, ge=-90, le=90)
    longitude: float | None = Field(default=None, ge=-180, le=180)
    fill_percentage: float | None = Field(default=None, ge=0, le=100)
    distance_cm: float | None = Field(default=None, ge=0, le=500)
    weight_kg: float | None = Field(default=None, ge=0)
    temperature_c: float | None = Field(default=None, ge=-30, le=90)
    humidity_pct: float | None = Field(default=None, ge=0, le=100)
    gas_ppm: float | None = Field(default=None, ge=0)
    battery_pct: float | None = Field(default=None, ge=0, le=100)


class FillForecastItem(BaseModel):
    dustbin_id: int
    code: str
    location: str
    area_type: str
    fill_percentage: float
    fill_rate_per_hour: float
    predicted_hours_to_full: float
    status: Literal["full", "soon", "later"]  # soon = within 6 hours


class FillForecastOut(BaseModel):
    target_fill: float
    note: str
    items: list[FillForecastItem]


class ForecastModelInfo(BaseModel):
    model: str
    target: str
    mae_hours: float
    rmse_hours: float
    r2: float
    baseline_mae_hours: float
    within_2h: float
    full_within_6h_precision: float
    full_within_6h_recall: float
    feature_importance: dict[str, float]
    raw_readings: int
    sensor_errors: int
    dataset_rows: int
    train_rows: int
    test_rows: int
    bins: int
    days: int
    split: str
    trained_at: str
    data: str
    note: str


class FillLevelStatus(BaseModel):
    dustbin_id: int
    code: str
    location: str
    fill_percentage: float
    accumulation_rate: float = 0
    is_simulated: bool = True
    needs_collection: bool
    threshold: float = 80
    last_reading_at: datetime | None


class SimulateIn(BaseModel):
    hours: float = Field(default=1.0, gt=0, le=72)


class SimulateOut(BaseModel):
    bins_updated: int
    bins_above_threshold: list[str]


# ---------- collection tasks ----------


class TaskCreate(BaseModel):
    dustbin_id: int
    priority: TaskPriority = TaskPriority.medium
    notes: str | None = None


class TaskAssign(BaseModel):
    driver_id: int


class TaskCancel(BaseModel):
    reason: str | None = None


class DustbinBrief(ORM):
    id: int
    code: str
    location: str
    latitude: float | None
    longitude: float | None
    fill_percentage: float


class DriverBrief(ORM):
    id: int
    code: str | None
    name: str
    availability: Availability


class TaskOut(ORM):
    id: int
    dustbin_id: int
    driver_id: int | None
    status: TaskStatus
    priority: TaskPriority
    fill_at_creation: float
    auto_created: bool
    notes: str | None
    created_at: datetime
    assigned_at: datetime | None
    started_at: datetime | None
    completed_at: datetime | None
    cancelled_at: datetime | None
    dustbin: DustbinBrief | None = None
    driver: DriverBrief | None = None


# ---------- alerts / notifications ----------
class AlertOut(ORM):
    id: int
    type: AlertType
    severity: str
    title: str
    message: str
    dustbin_id: int | None
    task_id: int | None
    driver_id: int | None
    emergency_id: int | None
    is_read: bool
    created_at: datetime


class UnreadCount(BaseModel):
    unread: int


# ---------- ML allocation ----------
class DriverSuggestion(BaseModel):
    driver_id: int
    code: str | None
    name: str
    availability: str
    vehicle: str | None
    score: float  # 0..100, model probability that the driver is suitable
    recommended: bool
    features: dict
    reasons: list[str]


class SuggestionsOut(BaseModel):
    task_id: int
    suggestions: list[DriverSuggestion]
    note: str


class ModelInfo(BaseModel):
    model: str
    data: str
    note: str
    trained_at: str
    accuracy: float
    precision: float
    recall: float
    f1: float
    confusion_matrix: list[list[int]]
    feature_importance: dict
    train_rows: int
    test_rows: int


# ---------- routes ----------
class RouteStopOut(ORM):
    sequence: int
    task_id: int
    dustbin_id: int
    latitude: float
    longitude: float
    distance_from_prev_km: float
    dustbin: DustbinBrief | None = None


class RouteOut(ORM):
    id: int
    driver_id: int
    total_distance_km: float
    distance_source: str
    start_latitude: float
    start_longitude: float
    duration_minutes: float | None = None
    path: list[list[float]] = []  # road path from Google; empty -> draw straight lines between stops
    google_maps_url: str | None = None  # open the route in Google Maps (works without a key)
    created_at: datetime
    driver: DriverBrief | None = None
    stops: list[RouteStopOut] = []


# ---------- emergencies ----------
class EmergencyCreate(BaseModel):
    type: EmergencyType
    description: str | None = Field(default=None, max_length=500)
    latitude: float | None = Field(default=None, ge=-90, le=90)
    longitude: float | None = Field(default=None, ge=-180, le=180)
    driver_id: int | None = None  # only used when an admin reports for a driver


class EmergencyOut(ORM):
    id: int
    driver_id: int
    type: EmergencyType
    description: str | None
    latitude: float | None
    longitude: float | None
    status: EmergencyStatus
    created_at: datetime
    resolved_at: datetime | None
    driver: DriverBrief | None = None


class ReassignmentOut(ORM):
    id: int
    task_id: int
    from_driver_id: int | None
    to_driver_id: int
    emergency_id: int | None
    reason: str
    confirmed_by: int | None
    created_at: datetime


class EmergencyDetail(EmergencyOut):
    affected_tasks: list[TaskOut] = []
    reassignments: list[ReassignmentOut] = []


class ReportedEmergency(BaseModel):
    emergency: EmergencyOut
    affected_task_ids: list[int]
    driver_availability: Availability


class TaskSuggestions(BaseModel):
    task: TaskOut
    suggestions: list[DriverSuggestion]


class EmergencySuggestionsOut(BaseModel):
    emergency_id: int
    tasks: list[TaskSuggestions]
    note: str


class ReassignIn(BaseModel):
    to_driver_id: int
    task_ids: list[int] | None = None  # default: all open tasks of the reporting driver


# ---------- system settings ----------
class SystemSettingsOut(ORM):
    fill_threshold: float
    simulator_enabled: bool
    simulator_hours_per_tick: float
    simulator_interval_seconds: int
    depot_latitude: float
    depot_longitude: float
    updated_at: datetime
    # read-only: whether the backend uses the Google Routes API (GOOGLE_MAPS_API_KEY in backend/.env)
    google_maps_enabled: bool = Field(default_factory=lambda: bool(settings.google_maps_api_key))


class SystemSettingsUpdate(BaseModel):
    fill_threshold: float | None = Field(default=None, ge=10, le=100)
    simulator_enabled: bool | None = None
    simulator_hours_per_tick: float | None = Field(default=None, gt=0, le=24)
    simulator_interval_seconds: int | None = Field(default=None, ge=5, le=3600)
    depot_latitude: float | None = Field(default=None, ge=-90, le=90)
    depot_longitude: float | None = Field(default=None, ge=-180, le=180)


# ---------- reports ----------
class SummaryOut(BaseModel):
    total_dustbins: int
    active_dustbins: int
    full_dustbins: int
    average_fill: float
    fill_threshold: float
    total_drivers: int
    available_drivers: int
    busy_drivers: int
    unavailable_drivers: int
    total_vehicles: int
    tasks_by_status: dict[str, int]
    open_emergencies: int
    unread_notifications: int


class DayCount(BaseModel):
    date: str
    created: int = 0
    completed: int = 0
    cancelled: int = 0


class CollectionHistoryOut(BaseModel):
    days: list[DayCount]
    recent_completed: list[TaskOut]


class DriverPerformance(BaseModel):
    driver_id: int
    code: str | None
    name: str
    availability: str
    completed: int
    open: int
    cancelled: int
    reassigned_away: int
    emergencies: int
    completion_rate: float
    avg_completion_minutes: float | None


class EmergencyStatsOut(BaseModel):
    total: int
    open: int
    resolved: int
    by_type: dict[str, int]
    by_day: list[dict]


class FillBucket(BaseModel):
    range: str
    count: int
