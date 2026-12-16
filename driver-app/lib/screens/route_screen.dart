import 'package:latlong2/latlong.dart';
import 'package:material_ui/material_ui.dart';

import '../api.dart';
import '../models.dart';
import '../route_map.dart';
import '../widgets.dart';

/// The optimised route the admin generated (OR-Tools). In-app map: Google Maps when built with a key,
/// OpenStreetMap otherwise; turn-by-turn navigation: Google Maps app (button at the bottom).
class RouteScreen extends StatefulWidget {
  const RouteScreen({super.key});

  @override
  State<RouteScreen> createState() => _RouteScreenState();
}

class _RouteScreenState extends State<RouteScreen> {
  late Future<DriverRoute?> _route;

  @override
  void initState() {
    super.initState();
    _route = _load();
  }

  Future<DriverRoute?> _load() async {
    try {
      return DriverRoute.fromJson(await Api.instance.get('/routes/my') as Map<String, dynamic>);
    } on ApiException catch (e) {
      if (e.statusCode == 404) return null; // no route generated yet
      rethrow;
    }
  }

  void _refresh() => setState(() => _route = _load());

  @override
  Widget build(BuildContext context) {
    return FutureBuilder<DriverRoute?>(
      future: _route,
      builder: (context, snap) {
        if (snap.connectionState != ConnectionState.done) return const Center(child: CircularProgressIndicator());
        if (snap.hasError) return ErrorView(snap.error.toString(), onRetry: _refresh);
        final route = snap.data;
        if (route == null || route.stops.isEmpty) {
          return Column(mainAxisAlignment: MainAxisAlignment.center, children: [
            const EmptyView(Icons.alt_route, 'No route yet.\nThe admin generates your route after assigning tasks.'),
            OutlinedButton.icon(onPressed: _refresh, icon: const Icon(Icons.refresh), label: const Text('Refresh')),
          ]);
        }
        return _routeView(route);
      },
    );
  }

  Widget _routeView(DriverRoute route) {
    final start = LatLng(route.startLat, route.startLng);
    final stops = [for (final s in route.stops) LatLng(s.latitude, s.longitude)];
    // road path from Google when the backend has a key; otherwise straight lines between the stops
    final line = route.path.isNotEmpty ? [for (final p in route.path) LatLng(p[0], p[1])] : [start, ...stops, start];

    return Column(children: [
      SizedBox(
        height: 320,
        child: RouteMap(
          start: start,
          stops: [for (final s in route.stops) RouteMapStop(LatLng(s.latitude, s.longitude), '${s.sequence}')],
          line: line,
        ),
      ),
      Padding(
        padding: const EdgeInsets.fromLTRB(16, 12, 16, 4),
        child: Row(children: [
          Expanded(
            child: Text(
              '${route.stops.length} stops · ${route.totalKm.toStringAsFixed(1)} km round trip'
              '${route.durationMinutes != null ? ' · ~${route.durationMinutes!.round()} min' : ''}',
              style: const TextStyle(fontWeight: FontWeight.w600),
            ),
          ),
          IconButton(onPressed: _refresh, icon: const Icon(Icons.refresh), tooltip: 'Refresh'),
        ]),
      ),
      if (route.googleMapsUrl != null)
        Padding(
          padding: const EdgeInsets.symmetric(horizontal: 16),
          child: SizedBox(
            width: double.infinity,
            child: FilledButton.icon(
              onPressed: () => openGoogleMaps(context, route.googleMapsUrl!),
              icon: const Icon(Icons.navigation),
              label: const Text('Start navigation in Google Maps'),
            ),
          ),
        ),
      Expanded(
        child: ListView(children: [
          for (final s in route.stops)
            ListTile(
              leading: CircleAvatar(backgroundColor: brandGreen, foregroundColor: Colors.white, child: Text('${s.sequence}')),
              title: Text('${s.dustbin?.code ?? 'Dustbin'} · Task #${s.taskId}'),
              subtitle: Text('${s.dustbin?.location ?? ''}\n${s.legKm.toStringAsFixed(2)} km from previous stop'),
              isThreeLine: true,
              trailing: IconButton(
                icon: const Icon(Icons.navigation_outlined),
                tooltip: 'Navigate to this stop',
                onPressed: () => openGoogleMaps(context, navigateToUrl(s.latitude, s.longitude)),
              ),
            ),
        ]),
      ),
    ]);
  }
}
