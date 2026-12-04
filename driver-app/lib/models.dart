/// Plain data classes for the JSON the backend returns.
library;

double _d(dynamic v) => (v as num?)?.toDouble() ?? 0;

/// The backend stores UTC without a timezone ("2026-12-04T10:00:00"); show it in local time.
DateTime? parseUtc(dynamic v) {
  if (v == null) return null;
  final s = v as String;
  return DateTime.parse(s.endsWith('Z') || s.contains('+') ? s : '${s}Z').toLocal();
}

String formatDateTime(DateTime? t) {
  if (t == null) return '-';
  String two(int n) => n.toString().padLeft(2, '0');
  return '${two(t.day)}/${two(t.month)}/${t.year} ${two(t.hour)}:${two(t.minute)}';
}

class Dustbin {
  Dustbin.fromJson(Map<String, dynamic> j)
      : id = j['id'] as int,
        code = j['code'] as String,
        location = j['location'] as String,
        latitude = (j['latitude'] as num?)?.toDouble(),
        longitude = (j['longitude'] as num?)?.toDouble(),
        fill = _d(j['fill_percentage']);

  final int id;
  final String code;
  final String location;
  final double? latitude;
  final double? longitude;
  final double fill;

  bool get hasGps => latitude != null && longitude != null;
}

class Task {
  Task.fromJson(Map<String, dynamic> j)
      : id = j['id'] as int,
        status = j['status'] as String,
        priority = j['priority'] as String,
        fillAtCreation = _d(j['fill_at_creation']),
        notes = j['notes'] as String?,
        assignedAt = parseUtc(j['assigned_at']),
        completedAt = parseUtc(j['completed_at']),
        dustbin = j['dustbin'] == null ? null : Dustbin.fromJson(j['dustbin'] as Map<String, dynamic>);

  final int id;
  final String status; // assigned, in_progress, completed, cancelled
  final String priority; // low, medium, high
  final double fillAtCreation;
  final String? notes;
  final DateTime? assignedAt;
  final DateTime? completedAt;
  final Dustbin? dustbin;
}

class RouteStop {
  RouteStop.fromJson(Map<String, dynamic> j)
      : sequence = j['sequence'] as int,
        taskId = j['task_id'] as int,
        latitude = _d(j['latitude']),
        longitude = _d(j['longitude']),
        legKm = _d(j['distance_from_prev_km']),
        dustbin = j['dustbin'] == null ? null : Dustbin.fromJson(j['dustbin'] as Map<String, dynamic>);

  final int sequence;
  final int taskId;
  final double latitude;
  final double longitude;
  final double legKm;
  final Dustbin? dustbin;
}

class DriverRoute {
  DriverRoute.fromJson(Map<String, dynamic> j)
      : totalKm = _d(j['total_distance_km']),
        distanceSource = j['distance_source'] as String,
        startLat = _d(j['start_latitude']),
        startLng = _d(j['start_longitude']),
        durationMinutes = (j['duration_minutes'] as num?)?.toDouble(),
        path = [for (final p in (j['path'] as List? ?? [])) [_d(p[0]), _d(p[1])]],
        googleMapsUrl = j['google_maps_url'] as String?,
        createdAt = parseUtc(j['created_at']),
        stops = [for (final s in j['stops'] as List) RouteStop.fromJson(s as Map<String, dynamic>)];

  final double totalKm;
  final String distanceSource; // google or haversine
  final double startLat;
  final double startLng;
  final double? durationMinutes;
  final List<List<double>> path; // road path from Google; empty without a key
  final String? googleMapsUrl;
  final DateTime? createdAt;
  final List<RouteStop> stops;
}

class DriverProfile {
  DriverProfile.fromJson(Map<String, dynamic> j)
      : id = j['id'] as int,
        code = j['code'] as String?,
        name = j['name'] as String,
        phone = j['phone'] as String?,
        availability = j['availability'] as String,
        completionRate = _d(j['completion_rate']),
        workload = j['current_workload'] as int,
        latitude = (j['last_latitude'] as num?)?.toDouble(),
        longitude = (j['last_longitude'] as num?)?.toDouble(),
        vehicle = j['vehicle'] == null
            ? null
            : '${j['vehicle']['plate_number']} (${j['vehicle']['vehicle_type']})';

  final int id;
  final String? code;
  final String name;
  final String? phone;
  final String availability; // available, busy, unavailable
  final double completionRate; // 0..1
  final int workload;
  final double? latitude;
  final double? longitude;
  final String? vehicle;
}

const emergencyLabels = {
  'vehicle_breakdown': 'Vehicle breakdown',
  'heavy_traffic': 'Heavy traffic',
  'road_blockage': 'Road blockage',
  'other': 'Other',
};

class Emergency {
  Emergency.fromJson(Map<String, dynamic> j)
      : id = j['id'] as int,
        type = j['type'] as String,
        description = j['description'] as String?,
        status = j['status'] as String,
        createdAt = parseUtc(j['created_at']),
        resolvedAt = parseUtc(j['resolved_at']);

  final int id;
  final String type;
  final String? description;
  final String status; // reported, resolved
  final DateTime? createdAt;
  final DateTime? resolvedAt;

  String get label => emergencyLabels[type] ?? type;
}
