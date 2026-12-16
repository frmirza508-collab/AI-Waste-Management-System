import 'dart:convert';
import 'dart:io' show Platform;

import 'package:flutter/foundation.dart' show kIsWeb;
import 'package:flutter_map/flutter_map.dart' as osm;
import 'package:google_maps_flutter/google_maps_flutter.dart' as gm;
import 'package:http/http.dart' as http;
import 'package:latlong2/latlong.dart';
import 'package:material_ui/material_ui.dart';

import 'theme.dart';

/// Same key the Android build puts in the manifest. Build with:
///   flutter build apk --dart-define=MAPS_API_KEY=YOUR_KEY   (and MAPS_API_KEY set for Gradle)
const mapsApiKey = String.fromEnvironment('MAPS_API_KEY');

/// Google Maps on Android when a key was supplied; OpenStreetMap otherwise (web, tests, no key).
bool get useGoogleMaps => mapsApiKey.isNotEmpty && !kIsWeb && Platform.isAndroid;

class RouteMapStop {
  const RouteMapStop(this.point, this.label);
  final LatLng point;
  final String label;
}

class PlaceHit {
  const PlaceHit(this.name, this.address, this.point);
  final String name;
  final String address;
  final LatLng point;
}

/// Place search: Google Places (Text Search, New) with a key, OpenStreetMap Nominatim without one.
Future<List<PlaceHit>> searchPlaces(String query) async {
  if (mapsApiKey.isNotEmpty) {
    final res = await http.post(
      Uri.parse('https://places.googleapis.com/v1/places:searchText'),
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': mapsApiKey,
        'X-Goog-FieldMask': 'places.displayName,places.formattedAddress,places.location',
      },
      body: jsonEncode({'textQuery': query, 'maxResultCount': 6}),
    );
    if (res.statusCode != 200) throw Exception('Google search failed (${res.statusCode})');
    final places = (jsonDecode(res.body)['places'] as List?) ?? [];
    return [
      for (final p in places)
        PlaceHit(p['displayName']?['text'] ?? '', p['formattedAddress'] ?? '',
            LatLng((p['location']['latitude'] as num).toDouble(), (p['location']['longitude'] as num).toDouble())),
    ];
  }
  final res = await http.get(
    Uri.parse('https://nominatim.openstreetmap.org/search?format=jsonv2&limit=6&q=${Uri.encodeQueryComponent(query)}'),
    headers: {'User-Agent': 'ZeroTouchDriver/1.0 (final year project)', 'Accept-Language': 'en'},
  );
  if (res.statusCode != 200) throw Exception('Search is not available right now');
  return [
    for (final r in jsonDecode(res.body) as List)
      PlaceHit((r['display_name'] as String).split(', ').first, (r['display_name'] as String).split(', ').skip(1).join(', '),
          LatLng(double.parse(r['lat']), double.parse(r['lon']))),
  ];
}

/// The driver's route: start point, numbered stops and the line between them, with a place search on top.
class RouteMap extends StatefulWidget {
  const RouteMap({super.key, required this.start, required this.stops, required this.line});
  final LatLng start;
  final List<RouteMapStop> stops;
  final List<LatLng> line;

  @override
  State<RouteMap> createState() => _RouteMapState();
}

class _RouteMapState extends State<RouteMap> {
  final _osmCtl = osm.MapController();
  gm.GoogleMapController? _gm;
  PlaceHit? _found;

  LatLng get start => widget.start;
  List<RouteMapStop> get stops => widget.stops;
  List<LatLng> get line => widget.line;

  void _goTo(PlaceHit hit) {
    setState(() => _found = hit);
    if (useGoogleMaps) {
      _gm?.animateCamera(gm.CameraUpdate.newLatLngZoom(gm.LatLng(hit.point.latitude, hit.point.longitude), 16));
    } else {
      _osmCtl.move(hit.point, 16);
    }
  }

  @override
  Widget build(BuildContext context) => Stack(children: [
        Positioned.fill(child: useGoogleMaps ? _google() : _osm()),
        Positioned(left: 10, right: 10, top: 10, child: _PlaceSearch(onPick: _goTo)),
      ]);

  Widget _google() {
    gm.LatLng g(LatLng p) => gm.LatLng(p.latitude, p.longitude);
    final all = [start, ...stops.map((s) => s.point)];
    final bounds = gm.LatLngBounds(
      southwest: gm.LatLng(all.map((p) => p.latitude).reduce((a, b) => a < b ? a : b),
          all.map((p) => p.longitude).reduce((a, b) => a < b ? a : b)),
      northeast: gm.LatLng(all.map((p) => p.latitude).reduce((a, b) => a > b ? a : b),
          all.map((p) => p.longitude).reduce((a, b) => a > b ? a : b)),
    );
    return gm.GoogleMap(
      initialCameraPosition: gm.CameraPosition(target: g(start), zoom: 13),
      onMapCreated: (c) => (_gm = c, Future.delayed(
          const Duration(milliseconds: 300), () => c.animateCamera(gm.CameraUpdate.newLatLngBounds(bounds, 48)))),
      myLocationButtonEnabled: false,
      mapToolbarEnabled: false,
      markers: {
        gm.Marker(
          markerId: const gm.MarkerId('start'),
          position: g(start),
          infoWindow: const gm.InfoWindow(title: 'Start'),
          icon: gm.BitmapDescriptor.defaultMarkerWithHue(gm.BitmapDescriptor.hueYellow),
        ),
        for (final s in stops)
          gm.Marker(
            markerId: gm.MarkerId('stop-${s.label}'),
            position: g(s.point),
            infoWindow: gm.InfoWindow(title: 'Stop ${s.label}'),
            icon: gm.BitmapDescriptor.defaultMarkerWithHue(gm.BitmapDescriptor.hueAzure),
          ),
        if (_found != null)
          gm.Marker(
            markerId: const gm.MarkerId('found'),
            position: gm.LatLng(_found!.point.latitude, _found!.point.longitude),
            infoWindow: gm.InfoWindow(title: _found!.name),
            icon: gm.BitmapDescriptor.defaultMarkerWithHue(gm.BitmapDescriptor.hueOrange),
          ),
      },
      polylines: {
        gm.Polyline(polylineId: const gm.PolylineId('route'), points: line.map(g).toList(), width: 5, color: AppColors.brand),
      },
    );
  }

  Widget _osm() {
    Widget dot(String text, Color color, Color ink) => Container(
          alignment: Alignment.center,
          decoration: BoxDecoration(color: color, shape: BoxShape.circle, border: Border.all(color: Colors.white, width: 2)),
          child: Text(text, style: TextStyle(color: ink, fontWeight: FontWeight.bold, fontSize: 12)),
        );
    return osm.FlutterMap(
      mapController: _osmCtl,
      options: osm.MapOptions(
        initialCameraFit: osm.CameraFit.bounds(
            bounds: osm.LatLngBounds.fromPoints([start, ...stops.map((s) => s.point)]), padding: const EdgeInsets.all(40)),
      ),
      children: [
        osm.TileLayer(
          urlTemplate: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
          userAgentPackageName: 'com.fyp.wastemanagement.driver_app',
        ),
        osm.PolylineLayer(polylines: [osm.Polyline(points: line, strokeWidth: 4, color: AppColors.brand)]),
        osm.MarkerLayer(markers: [
          osm.Marker(point: start, width: 28, height: 28, child: dot('S', AppColors.sun, AppColors.night)),
          for (final s in stops)
            osm.Marker(point: s.point, width: 28, height: 28, child: dot(s.label, AppColors.brand, Colors.white)),
          if (_found != null)
            osm.Marker(point: _found!.point, width: 36, height: 36, child: const Icon(Icons.location_on, color: AppColors.warning, size: 36)),
        ]),
        Align(
          alignment: Alignment.bottomRight,
          child: Container(
            color: Colors.white70,
            padding: const EdgeInsets.symmetric(horizontal: 4, vertical: 2),
            child: const Text('© OpenStreetMap contributors', style: TextStyle(fontSize: 10)),
          ),
        ),
      ],
    );
  }
}

/// Search box over the map. Searches when the driver presses search on the keyboard
/// (OpenStreetMap's policy does not allow a request per keystroke).
class _PlaceSearch extends StatefulWidget {
  const _PlaceSearch({required this.onPick});
  final ValueChanged<PlaceHit> onPick;

  @override
  State<_PlaceSearch> createState() => _PlaceSearchState();
}

class _PlaceSearchState extends State<_PlaceSearch> {
  final _q = TextEditingController();
  List<PlaceHit>? _hits;
  String? _error;
  bool _busy = false;

  Future<void> _run() async {
    final q = _q.text.trim();
    if (q.length < 3) return;
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final hits = await searchPlaces(q);
      setState(() => _hits = hits);
    } catch (e) {
      setState(() {
        _hits = [];
        _error = e.toString().replaceFirst('Exception: ', '');
      });
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Material(
      elevation: 6,
      shadowColor: const Color(0x330A1530),
      borderRadius: BorderRadius.circular(14),
      color: Colors.white,
      child: Column(mainAxisSize: MainAxisSize.min, children: [
        TextField(
          controller: _q,
          textInputAction: TextInputAction.search,
          onSubmitted: (_) => _run(),
          decoration: InputDecoration(
            hintText: 'Search any place',
            prefixIcon: _busy
                ? const Padding(padding: EdgeInsets.all(14), child: SizedBox(width: 18, height: 18, child: CircularProgressIndicator(strokeWidth: 2)))
                : const Icon(Icons.search),
            suffixIcon: _hits != null
                ? IconButton(tooltip: 'Close results', icon: const Icon(Icons.close), onPressed: () => setState(() => _hits = null))
                : null,
            border: InputBorder.none,
            enabledBorder: InputBorder.none,
            focusedBorder: InputBorder.none,
            filled: false,
          ),
        ),
        if (_hits != null) ...[
          const Divider(height: 1),
          ConstrainedBox(
            constraints: const BoxConstraints(maxHeight: 220),
            child: ListView(shrinkWrap: true, padding: EdgeInsets.zero, children: [
              if (_error != null) ListTile(dense: true, title: Text(_error!, style: const TextStyle(color: AppColors.danger))),
              if (_hits!.isEmpty && _error == null) const ListTile(dense: true, title: Text('No places found')),
              for (final h in _hits!)
                ListTile(
                  dense: true,
                  leading: const Icon(Icons.place_outlined, color: AppColors.brand),
                  title: Text(h.name, maxLines: 1, overflow: TextOverflow.ellipsis),
                  subtitle: Text(h.address, maxLines: 1, overflow: TextOverflow.ellipsis),
                  onTap: () {
                    FocusScope.of(context).unfocus();
                    setState(() => _hits = null);
                    _q.text = h.name;
                    widget.onPick(h);
                  },
                ),
            ]),
          ),
        ],
      ]),
    );
  }
}
