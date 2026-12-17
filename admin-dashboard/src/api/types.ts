// Mirrors backend/app/schemas.py
export type Role = 'admin' | 'driver'
export type AccountStatus = 'active' | 'suspended' | 'pending'
export type Availability = 'available' | 'busy' | 'unavailable'
export type TaskStatus = 'pending' | 'assigned' | 'in_progress' | 'completed' | 'cancelled'
export type Priority = 'low' | 'medium' | 'high'
export type EmergencyType = 'vehicle_breakdown' | 'heavy_traffic' | 'road_blockage' | 'other'
export type AlertType = 'threshold' | 'emergency' | 'reassignment' | 'system' | 'registration'

export interface User {
  id: number; name: string; email: string; phone: string | null
  role: Role; status: AccountStatus; created_at: string
}

export interface Vehicle { id: number; plate_number: string; vehicle_type: string; capacity_kg: number; status: string }

export interface Driver {
  id: number; code: string | null; name: string; phone: string | null; license_no: string | null
  joining_date: string | null; availability: Availability; completion_rate: number; current_workload: number
  last_latitude: number | null; last_longitude: number | null; vehicle_id: number | null; user_id: number | null
  last_location_at?: string | null // when the driver app last sent its GPS position
  vehicle: Vehicle | null
}

export interface Dustbin {
  id: number; code: string; location: string; latitude: number | null; longitude: number | null
  capacity_litres: number; waste_type: string; status: 'active' | 'inactive'; fill_percentage: number
  accumulation_rate: number; created_at: string; needs_collection: boolean; area_type: AreaType | null
  device_id?: string | null // set when a sensor device registered this bin (real readings, not simulated)
}
export type AreaType = 'residential' | 'commercial' | 'market' | 'school' | 'hospital' | 'park'
export const AREA_TYPES: AreaType[] = ['residential', 'commercial', 'market', 'school', 'hospital', 'park']

export interface Reading {
  id: number; dustbin_id: number; fill_percentage: number; is_simulated: boolean; recorded_at: string
  distance_cm: number | null; weight_kg: number | null; temperature_c: number | null; humidity_pct: number | null
  gas_ppm: number | null; battery_pct: number | null
}

export interface FillForecastItem {
  dustbin_id: number; code: string; location: string; area_type: string; fill_percentage: number
  fill_rate_per_hour: number; predicted_hours_to_full: number; status: 'full' | 'soon' | 'later'
}
export interface FillForecast { target_fill: number; note: string; items: FillForecastItem[] }
export interface ForecastModelInfo {
  model: string; target: string; mae_hours: number; rmse_hours: number; r2: number; baseline_mae_hours: number
  within_2h: number; full_within_6h_precision: number; full_within_6h_recall: number
  feature_importance: Record<string, number>; raw_readings: number; sensor_errors: number; dataset_rows: number
  train_rows: number; test_rows: number; bins: number; days: number; split: string; trained_at: string; data: string; note: string
}

export interface DustbinBrief { id: number; code: string; location: string; latitude: number | null; longitude: number | null; fill_percentage: number }
export interface DriverBrief { id: number; code: string | null; name: string; availability: Availability }

export interface Task {
  id: number; dustbin_id: number; driver_id: number | null; status: TaskStatus; priority: Priority
  fill_at_creation: number; auto_created: boolean; notes: string | null; created_at: string
  assigned_at: string | null; started_at: string | null; completed_at: string | null; cancelled_at: string | null
  dustbin: DustbinBrief | null; driver: DriverBrief | null
}

export interface Alert {
  id: number; type: AlertType; severity: 'info' | 'warning' | 'critical'; title: string; message: string
  dustbin_id: number | null; task_id: number | null; driver_id: number | null; emergency_id: number | null
  is_read: boolean; created_at: string
}

export interface Suggestion {
  driver_id: number; code: string | null; name: string; availability: string; vehicle: string | null
  score: number; recommended: boolean; features: Record<string, number>; reasons: string[]
}
export interface SuggestionsOut { task_id: number; suggestions: Suggestion[]; note: string }

export interface ModelInfo {
  model: string; data: string; note: string; trained_at: string; accuracy: number; precision: number
  recall: number; f1: number; confusion_matrix: number[][]; feature_importance: Record<string, number>
  train_rows: number; test_rows: number
}

export interface RouteStop {
  sequence: number; task_id: number; dustbin_id: number; latitude: number; longitude: number
  distance_from_prev_km: number; dustbin: DustbinBrief | null
}
export interface RouteOut {
  id: number; driver_id: number; total_distance_km: number; distance_source: string
  start_latitude: number; start_longitude: number; created_at: string; driver: DriverBrief | null; stops: RouteStop[]
  duration_minutes: number | null
  path: [number, number][] // road path from Google; empty without a key
  google_maps_url: string | null
}

export interface Emergency {
  id: number; driver_id: number; type: EmergencyType; description: string | null; latitude: number | null
  longitude: number | null; status: 'reported' | 'resolved'; created_at: string; resolved_at: string | null
  driver: DriverBrief | null
}
export interface Reassignment {
  id: number; task_id: number; from_driver_id: number | null; to_driver_id: number; emergency_id: number | null
  reason: string; confirmed_by: number | null; created_at: string
}
export interface EmergencyDetail extends Emergency { affected_tasks: Task[]; reassignments: Reassignment[] }
export interface EmergencySuggestions { emergency_id: number; tasks: { task: Task; suggestions: Suggestion[] }[]; note: string }

export interface Summary {
  total_dustbins: number; active_dustbins: number; full_dustbins: number; average_fill: number; fill_threshold: number
  total_drivers: number; available_drivers: number; busy_drivers: number; unavailable_drivers: number
  total_vehicles: number; tasks_by_status: Record<TaskStatus, number>; open_emergencies: number; unread_notifications: number
}
export interface DayCount { date: string; created: number; completed: number; cancelled: number }
export interface CollectionHistory { days: DayCount[]; recent_completed: Task[] }
export interface DriverPerformance {
  driver_id: number; code: string | null; name: string; availability: string; completed: number; open: number
  cancelled: number; reassigned_away: number; emergencies: number; completion_rate: number; avg_completion_minutes: number | null
}
export interface EmergencyStats { total: number; open: number; resolved: number; by_type: Record<string, number>; by_day: { date: string; count: number }[] }
export interface FillBucket { range: string; count: number }
export interface SystemSettings {
  fill_threshold: number; simulator_enabled: boolean; simulator_hours_per_tick: number
  simulator_interval_seconds: number; depot_latitude: number; depot_longitude: number; updated_at: string
  google_maps_enabled: boolean
}

/** GET /fill-levels/latest: values are simulated (no physical sensors). */
export interface FillLevelStatus {
  dustbin_id: number; code: string; location: string; fill_percentage: number; accumulation_rate: number
  is_simulated: boolean; needs_collection: boolean; threshold: number; last_reading_at: string | null
}
