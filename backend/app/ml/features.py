"""Feature names shared by the dataset, the trainer and the live allocation service."""

FEATURES = [
    "distance_km",             # driver position -> dustbin
    "driver_availability",     # 1 = available, 0.5 = busy, 0 = unavailable
    "current_workload",        # open tasks of the driver
    "vehicle_capacity",        # kg
    "estimated_task_load",     # kg of waste expected in the bin
    "dustbin_fill_percentage",
    "task_priority",           # 1 = low, 2 = medium, 3 = high
    "traffic_delay",           # minutes
    "emergency_status",        # 1 if the driver has an open emergency
    "driver_completion_rate",  # 0..1
]
LABEL = "suitable"  # 1 = suitable driver for the task, 0 = not suitable

AVAILABILITY_CODE = {"available": 1.0, "busy": 0.5, "unavailable": 0.0}
PRIORITY_CODE = {"low": 1, "medium": 2, "high": 3}
WASTE_DENSITY_KG_PER_LITRE = 0.15  # rough density of mixed municipal waste
