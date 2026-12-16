import 'dart:math' as math;

import 'package:flutter_map/flutter_map.dart' as osm;
import 'package:google_maps_flutter/google_maps_flutter.dart' as gm;
import 'package:latlong2/latlong.dart';
import 'package:material_ui/material_ui.dart';

import 'fx.dart';
import 'route_map.dart' show useGoogleMaps;
import 'theme.dart';

/// A bin as the Home map shows it (from GET /drivers/me/home).
class MapBin {
  const MapBin({required this.id, required this.code, required this.location, required this.point,
      required this.fill, required this.full, required this.sensor});
  final int id;
  final String code;
  final String location;
  final LatLng point;
  final double fill;
  final bool full;
  final bool sensor;
}

Color fillColor(double fill, {bool full = false}) =>
    full ? AppColors.danger : (fill >= 50 ? const Color(0xFFF59E0B) : const Color(0xFF38BDF8));

/// The Home map: the city's bins coloured by fill, the depot, the driver, and the route when there is one.
/// OpenStreetMap tiles (darkened at night); Google Maps when the app is built with MAPS_API_KEY.
class LiveMap extends StatefulWidget {
  const LiveMap({
    super.key,
    required this.controller,
    required this.me,
    required this.depot,
    required this.bins,
    this.onDuty = false,
    this.route = const [],
    this.stops = const [],
    this.onBinTap,
  });

  final osm.MapController controller;
  final LatLng me;
  final LatLng depot;
  final List<MapBin> bins;
  final bool onDuty;
  final List<LatLng> route;
  final List<LatLng> stops;
  final ValueChanged<MapBin>? onBinTap;

  @override
  State<LiveMap> createState() => _LiveMapState();
}

class _LiveMapState extends State<LiveMap> {
  @override
  Widget build(BuildContext context) => useGoogleMaps ? _google(context) : _osm(context);

  osm.CameraFit _fit() {
    final pts = [widget.me, widget.depot, ...widget.bins.map((b) => b.point), ...widget.stops];
    final spread = pts.map((p) => p.latitude).reduce(math.max) - pts.map((p) => p.latitude).reduce(math.min) +
        pts.map((p) => p.longitude).reduce(math.max) - pts.map((p) => p.longitude).reduce(math.min);
    if (spread < 0.002) return osm.CameraFit.coordinates(coordinates: [widget.me], maxZoom: 15);
    return osm.CameraFit.bounds(
      bounds: osm.LatLngBounds.fromPoints(pts),
      padding: const EdgeInsets.fromLTRB(48, 120, 48, 360), // room for the top bar and the bottom sheet
      maxZoom: 16,
    );
  }

  Widget _osm(BuildContext context) {
    final dark = context.isDark;
    return osm.FlutterMap(
      mapController: widget.controller,
      options: osm.MapOptions(
        initialCameraFit: _fit(),
        backgroundColor: dark ? const Color(0xFF0E1626) : const Color(0xFFF2EFE9),
      ),
      children: [
        osm.TileLayer(
          urlTemplate: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
          userAgentPackageName: 'com.fyp.wastemanagement.driver_app',
          tileBuilder: dark ? osm.darkModeTileBuilder : null, // night mode: the same map, inverted to dark
        ),
        if (widget.route.length > 1)
          osm.PolylineLayer(polylines: [
            osm.Polyline(points: widget.route, strokeWidth: 7, color: const Color(0x551D4ED8)),
            osm.Polyline(points: widget.route, strokeWidth: 4, color: dark ? const Color(0xFF60A5FA) : AppColors.brand),
          ]),
        osm.MarkerLayer(markers: [
          osm.Marker(point: widget.depot, width: 34, height: 34, child: const _DepotPin()),
          for (final b in widget.bins)
            osm.Marker(
              point: b.point,
              width: 64,
              height: 64,
              child: GestureDetector(onTap: () => widget.onBinTap?.call(b), child: _BinPin(bin: b)),
            ),
          for (var i = 0; i < widget.stops.length; i++)
            osm.Marker(point: widget.stops[i], width: 26, height: 26, alignment: Alignment.topLeft,
                child: _StopBadge(i + 1)),
          osm.Marker(point: widget.me, width: 160, height: 160, child: _MeDot(radar: widget.onDuty)),
        ]),
        Align(
          alignment: Alignment.bottomLeft,
          child: Padding(
            padding: const EdgeInsets.only(left: 6, bottom: 4),
            child: Text('© OpenStreetMap contributors',
                style: TextStyle(fontSize: 9, color: dark ? Colors.white54 : Colors.black54)),
          ),
        ),
      ],
    );
  }

  Widget _google(BuildContext context) {
    gm.LatLng g(LatLng p) => gm.LatLng(p.latitude, p.longitude);
    double hue(MapBin b) => b.full ? gm.BitmapDescriptor.hueRed
        : (b.fill >= 50 ? gm.BitmapDescriptor.hueOrange : gm.BitmapDescriptor.hueAzure);
    return gm.GoogleMap(
      initialCameraPosition: gm.CameraPosition(target: g(widget.me), zoom: 14),
      myLocationButtonEnabled: false,
      mapToolbarEnabled: false,
      zoomControlsEnabled: false,
      padding: const EdgeInsets.only(top: 100, bottom: 320),
      markers: {
        gm.Marker(markerId: const gm.MarkerId('me'), position: g(widget.me),
            icon: gm.BitmapDescriptor.defaultMarkerWithHue(gm.BitmapDescriptor.hueBlue),
            infoWindow: const gm.InfoWindow(title: 'You')),
        gm.Marker(markerId: const gm.MarkerId('depot'), position: g(widget.depot),
            icon: gm.BitmapDescriptor.defaultMarkerWithHue(gm.BitmapDescriptor.hueYellow),
            infoWindow: const gm.InfoWindow(title: 'Depot')),
        for (final b in widget.bins)
          gm.Marker(markerId: gm.MarkerId('bin-${b.id}'), position: g(b.point),
              icon: gm.BitmapDescriptor.defaultMarkerWithHue(hue(b)),
              infoWindow: gm.InfoWindow(title: '${b.code} · ${b.fill.round()}%', snippet: b.location),
              onTap: () => widget.onBinTap?.call(b)),
      },
      polylines: {
        if (widget.route.length > 1)
          gm.Polyline(polylineId: const gm.PolylineId('route'), points: widget.route.map(g).toList(),
              width: 5, color: AppColors.brand),
      },
    );
  }
}

/// A bin: a round badge in its fill colour with the percentage; a full bin pulses.
class _BinPin extends StatefulWidget {
  const _BinPin({required this.bin});
  final MapBin bin;

  @override
  State<_BinPin> createState() => _BinPinState();
}

class _BinPinState extends State<_BinPin> with SingleTickerProviderStateMixin {
  late final _pulse = AnimationController(vsync: this, duration: const Duration(milliseconds: 1600));

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (widget.bin.full && motionAllowed(context) && !_pulse.isAnimating) _pulse.repeat();
  }

  @override
  void dispose() {
    _pulse.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final b = widget.bin;
    final color = fillColor(b.fill, full: b.full);
    return Semantics(
      label: '${b.code}, ${b.fill.round()} percent full',
      button: true,
      child: AnimatedBuilder(
        animation: _pulse,
        builder: (context, _) => Stack(alignment: Alignment.center, children: [
          if (b.full)
            Container(
              width: 34 + 30 * _pulse.value,
              height: 34 + 30 * _pulse.value,
              decoration: BoxDecoration(shape: BoxShape.circle, color: color.withValues(alpha: 0.35 * (1 - _pulse.value))),
            ),
          Container(
            width: 36,
            height: 36,
            decoration: BoxDecoration(
              shape: BoxShape.circle,
              color: Colors.white,
              boxShadow: const [BoxShadow(color: Color(0x40000000), blurRadius: 6, offset: Offset(0, 2))],
            ),
            padding: const EdgeInsets.all(3),
            child: Stack(alignment: Alignment.center, children: [
              SizedBox.expand(
                child: CircularProgressIndicator(
                  value: b.fill / 100, strokeWidth: 3.5, color: color, backgroundColor: const Color(0xFFE2E8F0)),
              ),
              Text('${b.fill.round()}', style: TextStyle(fontSize: 11, fontWeight: FontWeight.w800, color: color)),
            ]),
          ),
          if (b.sensor)
            Positioned(
              right: 12,
              top: 10,
              child: Container(
                width: 14,
                height: 14,
                decoration: BoxDecoration(color: AppColors.brand, shape: BoxShape.circle,
                    border: Border.all(color: Colors.white, width: 1.5)),
                child: const Icon(Icons.sensors, size: 9, color: Colors.white),
              ),
            ),
        ]),
      ),
    );
  }
}

/// The driver: a blue dot; on duty a radar sweeps out from it, like a ride app waiting for jobs.
class _MeDot extends StatefulWidget {
  const _MeDot({required this.radar});
  final bool radar;

  @override
  State<_MeDot> createState() => _MeDotState();
}

class _MeDotState extends State<_MeDot> with SingleTickerProviderStateMixin {
  late final _c = AnimationController(vsync: this, duration: const Duration(milliseconds: 2400));

  void _sync() {
    final run = widget.radar && motionAllowed(context);
    if (run && !_c.isAnimating) _c.repeat();
    if (!run && _c.isAnimating) _c.stop();
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _sync();
  }

  @override
  void didUpdateWidget(covariant _MeDot old) {
    super.didUpdateWidget(old);
    _sync();
  }

  @override
  void dispose() {
    _c.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => IgnorePointer(
        child: AnimatedBuilder(
          animation: _c,
          builder: (context, _) => CustomPaint(painter: _RadarPainter(widget.radar ? _c.value : -1)),
        ),
      );
}

class _RadarPainter extends CustomPainter {
  _RadarPainter(this.t);
  final double t; // 0..1, or -1 for no radar

  @override
  void paint(Canvas canvas, Size size) {
    final c = size.center(Offset.zero);
    final maxR = size.width / 2;
    if (t >= 0) {
      for (final k in [0.0, 0.5]) {
        final p = (t + k) % 1;
        canvas.drawCircle(c, 10 + (maxR - 10) * p,
            Paint()..color = const Color(0xFF3B82F6).withValues(alpha: 0.35 * (1 - p)));
      }
      // sweeping beam
      final sweep = Paint()
        ..shader = SweepGradient(
          startAngle: 0,
          endAngle: math.pi / 2,
          colors: const [Color(0x003B82F6), Color(0x553B82F6)],
          transform: GradientRotation(t * 2 * math.pi),
        ).createShader(Rect.fromCircle(center: c, radius: maxR * .8));
      canvas.drawCircle(c, maxR * .8, sweep);
    }
    canvas.drawCircle(c, 16, Paint()..color = const Color(0x333B82F6));
    canvas.drawCircle(c, 9, Paint()..color = Colors.white);
    canvas.drawCircle(c, 6.5, Paint()..color = const Color(0xFF2563EB));
  }

  @override
  bool shouldRepaint(_RadarPainter old) => old.t != t;
}

class _DepotPin extends StatelessWidget {
  const _DepotPin();

  @override
  Widget build(BuildContext context) => Tooltip(
        message: 'Depot',
        child: Container(
          decoration: BoxDecoration(
            color: AppColors.night,
            borderRadius: BorderRadius.circular(10),
            border: Border.all(color: AppColors.sun, width: 2),
          ),
          child: const Icon(Icons.local_shipping_rounded, size: 18, color: AppColors.sun),
        ),
      );
}

class _StopBadge extends StatelessWidget {
  const _StopBadge(this.n);
  final int n;

  @override
  Widget build(BuildContext context) => Container(
        alignment: Alignment.center,
        decoration: BoxDecoration(color: AppColors.sun, shape: BoxShape.circle, border: Border.all(color: AppColors.night, width: 2)),
        child: Text('$n', style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w900, color: AppColors.night)),
      );
}
