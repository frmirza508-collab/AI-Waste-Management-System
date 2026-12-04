"""ScenarioGenerator: builds a SYNTHETIC dataset for driver allocation.

There is no historical data in this project, so each row is a (task, candidate driver) pair
generated under one of 12 scenario types. The label comes from a rule-based suitability score
plus random noise. Models trained on it show that the pipeline works; they are NOT a
real-world validation."""
import numpy as np
import pandas as pd

from app.ml.features import FEATURES, LABEL, WASTE_DENSITY_KG_PER_LITRE

# multipliers / overrides applied on top of the normal-day distributions
SCENARIOS = {
    "normal_day": {},
    "heavy_traffic": {"traffic": (20, 60)},
    "driver_unavailable": {"p_unavailable": 0.4},
    "high_workload": {"workload": (3, 9)},
    "multiple_full_bins": {"fill": (85, 100), "p_high": 0.6},
    "emergency": {"p_emergency": 0.3, "traffic": (5, 40)},
    "road_blockage": {"traffic": (30, 90), "distance": (3, 25)},
    "low_capacity_vehicles": {"capacity": (300, 900), "bin_litres": (660, 1100)},
    "long_distance": {"distance": (8, 30)},
    "peak_hours": {"traffic": (15, 45), "workload": (2, 6), "fill": (80, 100)},
    "new_drivers": {"completion": (0.4, 0.8)},
    "high_priority_tasks": {"p_high": 0.8, "fill": (90, 100)},
}


def suitability_score(r: dict) -> float:
    """Rule used to label the synthetic rows (0..1)."""
    if r["driver_availability"] == 0 or r["emergency_status"] == 1:
        return 0.0
    if r["estimated_task_load"] > r["vehicle_capacity"]:
        return 0.05
    score = (0.30 * (1 - min(r["distance_km"] / 20, 1))
             + 0.20 * (1 - min(r["current_workload"] / 8, 1))
             + 0.20 * r["driver_completion_rate"]
             + 0.15 * (1 - min(r["traffic_delay"] / 60, 1))
             + 0.10 * (1.0 if r["driver_availability"] == 1 else 0.4)
             + 0.05 * min((r["vehicle_capacity"] - r["estimated_task_load"]) / 1000, 1))
    # urgent tasks favour close drivers a bit more
    if r["task_priority"] == 3 and r["distance_km"] > 10:
        score -= 0.1
    return score


class ScenarioGenerator:
    def __init__(self, tasks_per_scenario: int = 500, drivers_per_task: int = 6, seed: int = 42):
        self.tasks_per_scenario = tasks_per_scenario
        self.drivers_per_task = drivers_per_task
        self.rng = np.random.default_rng(seed)

    def _u(self, lo_hi):
        return float(self.rng.uniform(*lo_hi))

    def generate(self) -> pd.DataFrame:
        rows, task_id = [], 0
        for scenario, p in SCENARIOS.items():
            for _ in range(self.tasks_per_scenario):
                task_id += 1
                fill = self._u(p.get("fill", (75, 100)))
                litres = self._u(p.get("bin_litres", (120, 1100)))
                load = round(litres * fill / 100 * WASTE_DENSITY_KG_PER_LITRE, 1)
                priority = 3 if self.rng.random() < p.get("p_high", 0.25) else int(self.rng.choice([1, 2]))
                for d in range(self.drivers_per_task):
                    if self.rng.random() < p.get("p_unavailable", 0.08):
                        avail = 0.0
                    else:
                        avail = 0.5 if self.rng.random() < 0.25 else 1.0
                    r = {
                        "scenario": scenario,
                        "driver_id": d + 1,
                        "task_id": task_id,
                        "distance_km": round(self._u(p.get("distance", (0.3, 15))), 2),
                        "driver_availability": avail,
                        "current_workload": int(self.rng.integers(*p.get("workload", (0, 6)))),
                        "vehicle_capacity": round(self._u(p.get("capacity", (600, 3000)))),
                        "estimated_task_load": load,
                        "dustbin_fill_percentage": round(fill, 1),
                        "task_priority": priority,
                        "traffic_delay": round(self._u(p.get("traffic", (0, 15))), 1),
                        "emergency_status": int(self.rng.random() < p.get("p_emergency", 0.03)),
                        "driver_completion_rate": round(self._u(p.get("completion", (0.7, 1.0))), 3),
                    }
                    noisy = suitability_score(r) + self.rng.normal(0, 0.04)
                    r[LABEL] = int(noisy >= 0.62)
                    rows.append(r)
        df = pd.DataFrame(rows)
        return df[["scenario", "driver_id", "task_id", *FEATURES, LABEL]]

    def save_csv(self, path) -> pd.DataFrame:
        df = self.generate()
        df.to_csv(path, index=False)
        return df
