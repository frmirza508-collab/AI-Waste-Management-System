# Driver Allocation Model - Report

> **Important: every number below comes from SYNTHETIC data.** It was produced by
> `ScenarioGenerator` and labelled with a rule-based suitability score plus random noise.
> The results show that the ML pipeline works end to end. They are **not** a real-world
> validation, and they say nothing about how the model would perform on real drivers.

## What the model does
For a collection task, every driver who is not `unavailable` is scored by a scikit-learn
`RandomForestClassifier`. The score is the predicted probability that the driver is "suitable".
The admin sees a ranked list and confirms one driver (`POST /tasks/{id}/assign`).
Nothing is assigned automatically. Route optimisation is a separate module (OR-Tools) and does not use ML.

## Dataset (`backend/ml/data/allocation_dataset.csv`)
- 12 scenario types x **500 cases each** = 6,000 task scenarios, with 6 candidate drivers per case = **36,000 rows**.
- Scenarios: normal_day, heavy_traffic, driver_unavailable, high_workload, multiple_full_bins,
  emergency, road_blockage, low_capacity_vehicles, long_distance, peak_hours, new_drivers, high_priority_tasks.
- Columns: driver_id, task_id, distance_km, driver_availability, current_workload, vehicle_capacity,
  estimated_task_load, dustbin_fill_percentage, task_priority, traffic_delay, emergency_status,
  driver_completion_rate, plus `scenario` and the label `suitable` (1/0).
- Label rule: unavailable or emergency means not suitable. A load bigger than the vehicle capacity
  means not suitable. Otherwise a weighted score (distance 30%, workload 20%, completion rate 20%,
  traffic 15%, availability 10%, spare capacity 5%) plus Gaussian noise (sd 0.04), cut at 0.62.
- Share of suitable rows is 59.8% overall. It ranges from 25% (road_blockage) to 80% (normal_day).

## Pipeline
`ScenarioGenerator`, then `DataPreprocessor` (column check, cleaning, stratified 80/20 split),
then `ModelTrainer` (Random Forest, 150 trees, max depth 12, balanced class weights), then a Joblib file.
At run time `DriverAllocationModel` loads that file and `AllocationService` builds live features from the DB.

Regenerate and retrain: `cd backend; .venv/Scripts/python -m scripts.train_model`
(or `POST /allocation/model/retrain` from the dashboard).

## Results on the synthetic test split (7,200 rows)
| Metric | Value |
|---|---|
| Accuracy | 0.924 |
| Precision | 0.941 |
| Recall | 0.932 |
| F1 | 0.936 |

Confusion matrix (rows = actual, columns = predicted):

| | predicted 0 | predicted 1 |
|---|---|---|
| actual 0 | 2638 | 253 |
| actual 1 | 294 | 4015 |

Top feature importances: distance_km 0.36, driver_availability 0.27, emergency_status 0.12,
traffic_delay 0.08, current_workload 0.07.

## Limitations
- The model mostly learns the labelling rule back, so high scores are expected and not impressive.
- Real use would need logged assignments and outcomes (on time, completed, rejected) for training and validation.
- There is no live traffic data. `traffic_delay` is only non-zero for drivers with an open emergency.
