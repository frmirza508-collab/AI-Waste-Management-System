"""Uses the fill-forecast Random Forest on the live database: features come from each bin's recent readings."""
from datetime import datetime

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.ml.fill_forecast import FillForecastModel, avg_rate
from app.ml.sensor_generator import AREA_CODE, TARGET_FILL, WASTE_CODE
from app.models import Dustbin, DustbinStatus, FillLevelReading
from app.services.system_settings import get_settings_row


def live_features(db: Session, b: Dustbin, hours_per_tick: float, now: datetime) -> dict:
    """Same features as in training. Simulated readings are hours_per_tick simulated hours apart;
    a drop of more than 20 points means the bin was emptied (start of a new fill cycle)."""
    recent = db.scalars(select(FillLevelReading).where(FillLevelReading.dustbin_id == b.id)
                        .order_by(FillLevelReading.id.desc()).limit(48)).all()
    cycle = []  # newest first, stops at the last emptying
    for r in recent:
        if cycle and cycle[-1].fill_percentage < r.fill_percentage - 20:
            break
        cycle.append(r)
    fills = [r.fill_percentage for r in cycle]

    def rate(hours: float) -> float:
        steps = min(max(int(round(hours / hours_per_tick)), 1), len(fills) - 1)
        if steps < 1:
            return b.accumulation_rate  # no history yet: use the configured rate
        return max(0.0, (fills[0] - fills[steps]) / (steps * hours_per_tick))

    latest = next((r for r in cycle if r.temperature_c is not None), None)
    since = min(len(cycle) * hours_per_tick, 96)
    return {"fill_percentage": b.fill_percentage, "fill_rate_1h": rate(1), "fill_rate_6h": rate(6),
            "fill_rate_avg": avg_rate(b.fill_percentage, since) if len(cycle) > 1 else b.accumulation_rate,
            "hours_since_collection": since, "hour_of_day": now.hour,
            "day_of_week": now.weekday(), "is_weekend": int(now.weekday() >= 5),
            "capacity_litres": b.capacity_litres, "area_type_code": AREA_CODE.get(b.area_type or "residential", 0),
            "waste_type_code": WASTE_CODE.get(b.waste_type, 0),
            "temperature_c": latest.temperature_c if latest else None,
            "gas_ppm": latest.gas_ppm if latest else None}


def forecast_bins(db: Session) -> list[dict]:
    hours_per_tick = get_settings_row(db).simulator_hours_per_tick or 1.0
    now = datetime.now()
    bins = db.scalars(select(Dustbin).where(Dustbin.status == DustbinStatus.active).order_by(Dustbin.code)).all()
    feats = [live_features(db, b, hours_per_tick, now) for b in bins]
    hours = FillForecastModel.get().predict_hours(feats)
    items = []
    for b, f, h in zip(bins, feats, hours):
        if b.fill_percentage >= TARGET_FILL:
            h = 0.0
        items.append({"dustbin_id": b.id, "code": b.code, "location": b.location,
                      "area_type": b.area_type or "residential", "fill_percentage": b.fill_percentage,
                      "fill_rate_per_hour": round(f["fill_rate_6h"], 2), "predicted_hours_to_full": h,
                      "status": "full" if h == 0 else ("soon" if h <= 6 else "later")})
    return sorted(items, key=lambda i: i["predicted_hours_to_full"])
