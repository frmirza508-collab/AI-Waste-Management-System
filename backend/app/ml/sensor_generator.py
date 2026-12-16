"""SYNTHETIC smart-bin sensor data. There is no real IoT hardware in this project.

Each simulated bin has the sensors a real smart bin would carry:
  ultrasonic distance (-> fill %), load cell (weight), temperature + humidity, gas (MQ-135 style, ppm), battery.
Fill speed depends on the area type, hour of day, weekday/weekend, bin size and a random per-bin factor.
A truck empties a bin some hours after it reaches 80%, and sometimes earlier on a normal round.
About 1% of readings are sensor errors and 0.5% have missing values, so the cleaning step has real work to do.

Two datasets are produced:
  sensor_readings.csv       raw hourly readings (what the sensors would send)
  fill_forecast_dataset.csv one row per reading with features + the label hours_to_full (for the ML model)
"""
import csv
import math
import random
from datetime import datetime, timedelta
from pathlib import Path

TARGET_FILL = 80.0  # the forecast model predicts the hours until a bin reaches this level

# base fill speed (% per hour for a 240 L bin)
AREA_TYPES = {"residential": 2.0, "commercial": 2.5, "market": 4.0, "school": 2.2, "hospital": 1.8, "park": 1.5}
AREA_CODE = {name: i for i, name in enumerate(AREA_TYPES)}
WASTE_TYPES = ["General waste", "Recyclable", "Organic"]
WASTE_CODE = {name: i for i, name in enumerate(WASTE_TYPES)}
WASTE_DENSITY = {"General waste": 0.15, "Recyclable": 0.08, "Organic": 0.35}  # kg per litre
GAS_FACTOR = {"General waste": 0.25, "Recyclable": 0.05, "Organic": 0.9}
BIN_DEPTH_CM = {120: 93, 240: 107, 660: 120, 1100: 135}  # inside height, for the ultrasonic sensor

RAW_COLUMNS = ["reading_id", "bin_id", "timestamp", "area_type", "waste_type", "capacity_litres",
               "ultrasonic_distance_cm", "fill_percentage", "weight_kg", "temperature_c", "humidity_pct",
               "gas_ppm", "battery_pct", "sensor_status", "collected"]


def bin_depth(capacity_litres: float) -> float:
    """Depth of the nearest standard bin size."""
    size = min(BIN_DEPTH_CM, key=lambda c: abs(c - capacity_litres))
    return BIN_DEPTH_CM[size]


def fill_from_distance(distance_cm: float, capacity_litres: float) -> float:
    depth = bin_depth(capacity_litres)
    return round(max(0.0, min(100.0, (depth - distance_cm) / depth * 100)), 1)


def activity(area: str, hour: int, weekend: bool) -> float:
    """How busy the area is at this hour (1.0 = average)."""
    day = 7 <= hour <= 21
    if area == "residential":
        a = 1.8 if hour in (7, 8, 9, 18, 19, 20, 21) else (1.0 if day else 0.3)
        return a * (1.2 if weekend else 1.0)
    if area == "commercial":
        a = 1.8 if 9 <= hour <= 18 else 0.2
        return a * (0.4 if weekend else 1.0)
    if area == "market":
        a = 2.0 if 10 <= hour <= 21 else 0.1
        return a * (1.3 if weekend else 1.0)
    if area == "school":
        return 0.05 if weekend else (2.5 if 8 <= hour <= 14 else 0.1)
    if area == "hospital":
        return 1.3 if day else 0.7
    a = 1.6 if 10 <= hour <= 19 else 0.2  # park
    return a * (1.8 if weekend else 1.0)


def sensor_values(fill: float, capacity_litres: float, waste_type: str, hour: int,
                  hours_since_collection: float, rng: random.Random, temp_offset: float = 0.0) -> dict:
    """What the sensors would read for a bin at this fill level. Also used by the live simulator."""
    depth = bin_depth(capacity_litres)
    organic = waste_type == "Organic"
    distance = max(2.0, min(depth + 5, depth * (1 - fill / 100) + rng.gauss(0, 1.2)))
    ambient = 24 + 8 * math.sin(2 * math.pi * (hour - 9) / 24) + temp_offset
    temperature = ambient + (2.5 if organic else 0.8) * min(hours_since_collection, 48) / 48 + rng.gauss(0, 0.5)
    humidity = max(15.0, min(98.0, 65 - 1.2 * (temperature - 24) + (8 if organic else 0) + rng.gauss(0, 4)))
    gas = (8 + rng.gauss(0, 1.5) + GAS_FACTOR.get(waste_type, 0.25) * fill
           * (1 + max(0.0, temperature - 20) / 15) * math.sqrt(max(hours_since_collection, 0) / 24))
    weight = capacity_litres * fill / 100 * WASTE_DENSITY.get(waste_type, 0.15) * rng.uniform(0.85, 1.15)
    return {"distance_cm": round(distance, 1), "weight_kg": round(max(weight, 0.0), 2),
            "temperature_c": round(temperature, 1), "humidity_pct": round(humidity, 1),
            "gas_ppm": round(max(gas, 0.0), 1)}


class SensorDataGenerator:
    def __init__(self, bins: int = 500, days: int = 10, seed: int = 42, start: datetime = datetime(2026, 11, 1)):
        self.bins, self.days, self.start = bins, days, start
        self.rng = random.Random(seed)

    def readings(self):
        """Yields one dict per bin per hour."""
        rng, reading_id = self.rng, 0
        for bin_id in range(1, self.bins + 1):
            area = rng.choice(list(AREA_TYPES))
            waste = rng.choices(WASTE_TYPES, weights=[0.6, 0.2, 0.2])[0]
            capacity = rng.choice(list(BIN_DEPTH_CM))
            speed = AREA_TYPES[area] * math.sqrt(240 / capacity) * rng.uniform(0.6, 1.5)
            temp_offset = rng.uniform(-3, 3)
            fill, since, battery = rng.uniform(0, 60), rng.uniform(0, 30), rng.uniform(60, 100)
            collect_at = None  # hour index when the truck will empty the bin
            for h in range(self.days * 24):
                t = self.start + timedelta(hours=h)
                collected = 0
                if collect_at is not None and h >= collect_at:
                    fill, since, collect_at, collected = rng.uniform(0, 4), 0.0, None, 1
                elif t.hour == 6 and fill > 40 and rng.random() < 0.15:  # emptied early on a normal round
                    fill, since, collected = rng.uniform(0, 4), 0.0, 1
                else:
                    weekend = t.weekday() >= 5
                    fill = min(100.0, fill + speed * activity(area, t.hour, weekend) * rng.lognormvariate(0, 0.25))
                    since += 1
                if fill >= TARGET_FILL and collect_at is None:
                    collect_at = h + rng.randint(1, 10)  # truck arrives 1-10 hours later
                battery = 100.0 if battery < 15 else battery - rng.uniform(0.02, 0.06)

                s = sensor_values(fill, capacity, waste, t.hour, since, rng, temp_offset)
                status, distance = "ok", s["distance_cm"]
                measured_fill = fill_from_distance(distance, capacity)
                if rng.random() < 0.01:  # faulty ultrasonic reading (blocked or out of range)
                    status, distance, measured_fill = "error", rng.choice([0.0, bin_depth(capacity) + 40]), None
                if rng.random() < 0.005:  # temperature/humidity sensor did not answer
                    s["temperature_c"] = s["humidity_pct"] = None
                reading_id += 1
                yield {"reading_id": reading_id, "bin_id": bin_id, "timestamp": t.isoformat(timespec="minutes"),
                       "area_type": area, "waste_type": waste, "capacity_litres": capacity,
                       "ultrasonic_distance_cm": distance, "fill_percentage": measured_fill,
                       "weight_kg": s["weight_kg"], "temperature_c": s["temperature_c"],
                       "humidity_pct": s["humidity_pct"], "gas_ppm": s["gas_ppm"],
                       "battery_pct": round(battery, 1), "sensor_status": status, "collected": collected}

    def save_csv(self, path) -> int:
        Path(path).parent.mkdir(parents=True, exist_ok=True)
        rows = 0
        with open(path, "w", newline="") as f:
            writer = csv.DictWriter(f, fieldnames=RAW_COLUMNS)
            writer.writeheader()
            for r in self.readings():
                writer.writerow(r)
                rows += 1
        return rows
