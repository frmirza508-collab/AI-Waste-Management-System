import 'package:flutter_map/flutter_map.dart' as osm;
import 'package:latlong2/latlong.dart';
import 'package:material_ui/material_ui.dart';

import '../api.dart';
import '../fx.dart';
import '../live_map.dart';
import '../models.dart';
import '../theme.dart';
import '../widgets.dart';

/// Home: a full-screen live map, like a ride-hailing driver app. It always shows the city's bins (coloured by
/// fill), the depot and the driver. With a route, the sheet shows the next bin to empty; without one, it shows
/// the duty slider, today's numbers and the bins that need collection. Everything comes from the API.
class DriveScreen extends StatefulWidget {
  const DriveScreen({super.key, required this.onOpenTasks});
  final VoidCallback onOpenTasks;

  @override
  State<DriveScreen> createState() => _DriveScreenState();
}

class _Home {
  _Home.fromJson(Map<String, dynamic> j)
      : name = j['name'] as String,
        onDuty = j['availability'] == 'available',
        busy = j['availability'] == 'busy',
        threshold = (j['threshold'] as num).toDouble(),
        depot = LatLng((j['depot_latitude'] as num).toDouble(), (j['depot_longitude'] as num).toDouble()),
        me = j['my_latitude'] == null
            ? null
            : LatLng((j['my_latitude'] as num).toDouble(), (j['my_longitude'] as num).toDouble()),
        openTasks = j['open_tasks'] as int,
        doneToday = j['done_today'] as int,
        doneTotal = j['done_total'] as int,
        bins = [
          for (final b in j['bins'] as List)
            MapBin(
              id: b['id'] as int,
              code: b['code'] as String,
              location: b['location'] as String,
              point: LatLng((b['latitude'] as num).toDouble(), (b['longitude'] as num).toDouble()),
              fill: (b['fill_percentage'] as num).toDouble(),
              full: b['needs_collection'] as bool,
              sensor: b['sensor'] as bool,
            ),
        ];

  final String name;
  final bool onDuty, busy;
  final double threshold;
  final LatLng depot;
  final LatLng? me;
  final int openTasks, doneToday, doneTotal;
  final List<MapBin> bins;
}

class _Data {
  _Data(this.home, this.route, this.tasks);
  final _Home home;
  final DriverRoute? route;
  final Map<int, Task> tasks; // open tasks by id
}

class _DriveScreenState extends State<DriveScreen> {
  final _map = osm.MapController();
  late Future<_Data> _data;
  bool _working = false;
  bool? _dutyOverride; // shows the new duty state at once while the request runs
  LatLng? _gps; // fresh phone position, when the driver shared it this session

  @override
  void initState() {
    super.initState();
    _data = _load();
  }

  Future<_Data> _load() async {
    final home = _Home.fromJson(await Api.instance.get('/drivers/me/home') as Map<String, dynamic>);
    DriverRoute? route;
    try {
      route = DriverRoute.fromJson(await Api.instance.get('/routes/my') as Map<String, dynamic>);
    } on ApiException catch (e) {
      if (e.statusCode != 404) rethrow; // 404 = no route generated yet
    }
    final list = await Api.instance.get('/tasks/my') as List;
    final tasks = {for (final t in list) (t as Map<String, dynamic>)['id'] as int: Task.fromJson(t)};
    return _Data(home, route, tasks);
  }

  Future<void> _refresh() async {
    final f = _load();
    setState(() => _data = f);
    try {
      await f;
    } catch (_) {/* shown by the FutureBuilder */}
  }

  Future<void> _locate({bool quiet = false}) async {
    try {
      final pos = await currentPosition();
      final p = LatLng(pos.latitude, pos.longitude);
      await Api.instance.put('/drivers/me/location', {'latitude': p.latitude, 'longitude': p.longitude});
      if (!mounted) return;
      setState(() => _gps = p);
      _map.move(p, 15);
    } catch (e) {
      if (!quiet && mounted) showMessage(context, e.toString().replaceFirst('Exception: ', ''), error: true);
    }
  }

  Future<void> _setDuty(bool on) async {
    setState(() => _dutyOverride = on);
    try {
      await Api.instance.patch('/drivers/me/availability', {'availability': on ? 'available' : 'unavailable'});
      if (mounted) showMessage(context, on ? 'You are on duty' : 'You are off duty');
      if (on) await _locate(quiet: true); // start point for the next route
      await _refresh();
    } on ApiException catch (e) {
      if (mounted) showMessage(context, e.message, error: true);
    } finally {
      if (mounted) setState(() => _dutyOverride = null);
    }
  }

  Future<void> _act(Task t, String action) async {
    if (action == 'complete') {
      final ok = await showDialog<bool>(
        context: context,
        builder: (c) => AlertDialog(
          title: const Text('Bin emptied?'),
          content: Text('Confirm that ${t.dustbin?.code ?? 'this dustbin'} has been emptied.'),
          actions: [
            TextButton(onPressed: () => Navigator.pop(c, false), child: const Text('Cancel')),
            FilledButton(onPressed: () => Navigator.pop(c, true), child: const Text('Yes, emptied')),
          ],
        ),
      );
      if (ok != true) return;
    }
    setState(() => _working = true);
    try {
      await Api.instance.post('/tasks/${t.id}/$action');
      if (mounted) {
        showMessage(context, action == 'start' ? 'On the way to ${t.dustbin?.code}' : '${t.dustbin?.code} emptied');
      }
      await _refresh();
    } on ApiException catch (e) {
      if (mounted) showMessage(context, e.message, error: true);
    } finally {
      if (mounted) setState(() => _working = false);
    }
  }

  void _showBin(MapBin b, LatLng from) {
    _map.move(b.point, 16);
    final km = const Distance().as(LengthUnit.Meter, from, b.point) / 1000;
    showModalBottomSheet<void>(
      context: context,
      showDragHandle: true,
      builder: (context) {
        final c = context.c;
        return SafeArea(
          child: Padding(
            padding: const EdgeInsets.fromLTRB(Gap.xl, 0, Gap.xl, Gap.xl),
            child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.start, children: [
              Row(children: [
                Expanded(
                  child: Text(b.code, style: TextStyle(fontSize: 22, fontWeight: FontWeight.w800, color: c.ink)),
                ),
                _FillRing(fill: b.fill, full: b.full, size: 54),
              ]),
              const SizedBox(height: 4),
              Text(b.location, style: TextStyle(color: c.body)),
              const SizedBox(height: Gap.md),
              Wrap(spacing: Gap.sm, runSpacing: Gap.sm, children: [
                _Chip(Icons.straighten, '${km.toStringAsFixed(1)} km from you'),
                _Chip(b.sensor ? Icons.sensors : Icons.auto_graph, b.sensor ? 'Live sensor' : 'Simulated fill'),
                if (b.full) const _Chip(Icons.warning_amber_rounded, 'Needs collection'),
              ]),
              const SizedBox(height: Gap.lg),
              FilledButton.icon(
                onPressed: () => openGoogleMaps(context, navigateToUrl(b.point.latitude, b.point.longitude)),
                icon: const Icon(Icons.navigation_outlined),
                label: const Text('Navigate here'),
              ),
            ]),
          ),
        );
      },
    );
  }

  @override
  Widget build(BuildContext context) {
    return FutureBuilder<_Data>(
      future: _data,
      builder: (context, snap) {
        if (!snap.hasData) {
          if (snap.hasError) return SafeArea(child: ErrorView(snap.error.toString(), onRetry: _refresh));
          return const Center(child: CircularProgressIndicator());
        }
        final d = snap.data!;
        final h = d.home;
        final onDuty = _dutyOverride ?? h.onDuty;
        final me = _gps ?? h.me ?? h.depot;
        final route = d.route;
        final open = [for (final s in route?.stops ?? <RouteStop>[]) if (d.tasks.containsKey(s.taskId)) s];
        final hasRoute = route != null && open.isNotEmpty;
        final line = !hasRoute
            ? <LatLng>[]
            : route.path.isNotEmpty
                ? [for (final p in route.path) LatLng(p[0], p[1])]
                : [LatLng(route.startLat, route.startLng), for (final s in open) LatLng(s.latitude, s.longitude)];

        return Stack(children: [
          Positioned.fill(
            child: LiveMap(
              controller: _map,
              me: me,
              depot: h.depot,
              bins: h.bins,
              onDuty: onDuty,
              route: line,
              stops: hasRoute ? [for (final s in open) LatLng(s.latitude, s.longitude)] : const [],
              onBinTap: (b) => _showBin(b, me),
            ),
          ),
          _TopBar(
            name: h.name,
            onDuty: onDuty,
            busy: h.busy,
            onLocate: _locate,
            onRefresh: _refresh,
          ),
          DraggableScrollableSheet(
            key: ValueKey(hasRoute),
            initialChildSize: hasRoute ? 0.34 : 0.42,
            minChildSize: 0.16,
            maxChildSize: 0.86,
            snap: true,
            builder: (context, scroll) => hasRoute
                ? _RouteSheet(
                    scroll: scroll,
                    next: open.first,
                    task: d.tasks[open.first.taskId]!,
                    rest: open.skip(1).toList(),
                    route: route,
                    working: _working,
                    onAction: (a) => _act(d.tasks[open.first.taskId]!, a),
                  )
                : _HomeSheet(
                    scroll: scroll,
                    home: h,
                    me: me,
                    onDuty: onDuty,
                    dutyBusy: _dutyOverride != null,
                    onToggleDuty: _setDuty,
                    onBin: (b) => _showBin(b, me),
                    onOpenTasks: widget.onOpenTasks,
                  ),
          ),
        ]);
      },
    );
  }
}

/// Floating bar over the map: who is driving and their duty state, plus locate and refresh.
class _TopBar extends StatelessWidget {
  const _TopBar({required this.name, required this.onDuty, required this.busy, required this.onLocate,
      required this.onRefresh});
  final String name;
  final bool onDuty, busy;
  final VoidCallback onLocate, onRefresh;

  @override
  Widget build(BuildContext context) {
    final status = busy ? 'Busy' : (onDuty ? 'On duty' : 'Off duty');
    final dot = busy ? const Color(0xFFF59E0B) : (onDuty ? AppColors.sun : const Color(0xFF94A3B8));
    return Positioned(
      top: 0,
      left: 0,
      right: 0,
      child: SafeArea(
        child: Padding(
          padding: const EdgeInsets.fromLTRB(Gap.lg, Gap.sm, Gap.lg, 0),
          child: Row(children: [
            _Pill(
              padding: const EdgeInsets.fromLTRB(6, 6, 16, 6),
              child: Row(mainAxisSize: MainAxisSize.min, children: [
                CircleAvatar(
                  radius: 16,
                  backgroundColor: AppColors.sun,
                  child: Text(name.isEmpty ? '?' : name[0].toUpperCase(),
                      style: const TextStyle(fontWeight: FontWeight.w900, color: AppColors.night)),
                ),
                const SizedBox(width: 10),
                Column(crossAxisAlignment: CrossAxisAlignment.start, mainAxisSize: MainAxisSize.min, children: [
                  Text(name.split(' ').first,
                      style: const TextStyle(fontWeight: FontWeight.w800, color: Colors.white, height: 1.1)),
                  Row(mainAxisSize: MainAxisSize.min, children: [
                    _Blink(on: onDuty, child: Container(width: 7, height: 7,
                        decoration: BoxDecoration(color: dot, shape: BoxShape.circle))),
                    const SizedBox(width: 5),
                    Text(status, style: const TextStyle(fontSize: 12, color: Color(0xCCDBEAFE))),
                  ]),
                ]),
              ]),
            ),
            const Spacer(),
            _RoundButton(icon: Icons.my_location, tooltip: 'Share my location', onTap: onLocate),
            const SizedBox(width: Gap.sm),
            _RoundButton(
              icon: context.isDark ? Icons.light_mode_outlined : Icons.dark_mode_outlined,
              tooltip: context.isDark ? 'Light mode' : 'Night mode',
              onTap: () => ThemeController.instance.set(context.isDark ? ThemeMode.light : ThemeMode.dark),
            ),
            const SizedBox(width: Gap.sm),
            _RoundButton(icon: Icons.refresh, tooltip: 'Refresh', onTap: onRefresh),
          ]),
        ),
      ),
    );
  }
}

class _RoundButton extends StatelessWidget {
  const _RoundButton({required this.icon, required this.tooltip, required this.onTap});
  final IconData icon;
  final String tooltip;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) => _Pill(
        padding: EdgeInsets.zero,
        child: IconButton(onPressed: onTap, tooltip: tooltip, icon: Icon(icon, color: Colors.white, size: 20)),
      );
}

class _Pill extends StatelessWidget {
  const _Pill({required this.child, this.padding = const EdgeInsets.symmetric(horizontal: 14, vertical: 10)});
  final Widget child;
  final EdgeInsets padding;

  @override
  Widget build(BuildContext context) => Container(
        padding: padding,
        decoration: BoxDecoration(
          color: AppColors.night.withValues(alpha: 0.92),
          borderRadius: BorderRadius.circular(999),
          boxShadow: const [BoxShadow(color: Color(0x40000000), blurRadius: 12, offset: Offset(0, 4))],
        ),
        child: child,
      );
}

/// Slowly blinks its child while [on] (the on-duty dot).
class _Blink extends StatefulWidget {
  const _Blink({required this.on, required this.child});
  final bool on;
  final Widget child;

  @override
  State<_Blink> createState() => _BlinkState();
}

class _BlinkState extends State<_Blink> with SingleTickerProviderStateMixin {
  late final _c = AnimationController(vsync: this, duration: const Duration(milliseconds: 900));

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _sync();
  }

  @override
  void didUpdateWidget(covariant _Blink old) {
    super.didUpdateWidget(old);
    _sync();
  }

  void _sync() {
    if (widget.on && motionAllowed(context)) {
      if (!_c.isAnimating) _c.repeat(reverse: true);
    } else {
      _c.value = 1;
      _c.stop();
    }
  }

  @override
  void dispose() {
    _c.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) =>
      FadeTransition(opacity: Tween(begin: 0.3, end: 1.0).animate(_c), child: widget.child);
}

class _Sheet extends StatelessWidget {
  const _Sheet({required this.scroll, required this.children});
  final ScrollController scroll;
  final List<Widget> children;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return Container(
      decoration: BoxDecoration(
        color: c.surface,
        borderRadius: const BorderRadius.vertical(top: Radius.circular(26)),
        boxShadow: const [BoxShadow(color: Color(0x33000000), blurRadius: 24, offset: Offset(0, -4))],
      ),
      child: ListView(controller: scroll, padding: const EdgeInsets.fromLTRB(Gap.lg, Gap.sm, Gap.lg, Gap.xl), children: [
        Center(
          child: Container(width: 40, height: 4, margin: const EdgeInsets.only(bottom: Gap.md),
              decoration: BoxDecoration(color: c.line, borderRadius: BorderRadius.circular(2))),
        ),
        ...children,
      ]),
    );
  }
}

String _greeting() {
  final h = DateTime.now().hour;
  return h < 5 ? 'Good night' : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
}

class _HomeSheet extends StatelessWidget {
  const _HomeSheet({required this.scroll, required this.home, required this.me, required this.onDuty,
      required this.dutyBusy, required this.onToggleDuty, required this.onBin, required this.onOpenTasks});
  final ScrollController scroll;
  final _Home home;
  final LatLng me;
  final bool onDuty, dutyBusy;
  final Future<void> Function(bool) onToggleDuty;
  final ValueChanged<MapBin> onBin;
  final VoidCallback onOpenTasks;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final full = home.bins.where((b) => b.full).length;
    final byFill = [...home.bins]..sort((a, b) => b.fill.compareTo(a.fill));
    const dist = Distance();

    return _Sheet(scroll: scroll, children: [
      Reveal(
        child: Text('${_greeting()}, ${home.name.split(' ').first}',
            style: TextStyle(fontSize: 24, fontWeight: FontWeight.w800, letterSpacing: -0.5, color: c.ink)),
      ),
      const SizedBox(height: 2),
      Text(
        home.busy
            ? 'You are marked busy until the admin resolves your emergency.'
            : onDuty
                ? 'You are on duty. When a bin fills up, the admin can send it to you.'
                : 'You are off duty. Swipe to start taking bins.',
        style: TextStyle(color: c.body),
      ),
      const SizedBox(height: Gap.lg),
      if (!home.busy)
        Reveal(delay: const Duration(milliseconds: 80), child: SwipeToDuty(on: onDuty, busy: dutyBusy, onChanged: onToggleDuty)),
      const SizedBox(height: Gap.lg),
      Reveal(
        delay: const Duration(milliseconds: 140),
        child: Row(children: [
          Expanded(child: _Stat(value: home.doneToday, label: 'Emptied today', icon: Icons.check_circle_outline)),
          const SizedBox(width: Gap.sm),
          Expanded(
            child: _Stat(value: home.openTasks, label: 'Open tasks', icon: Icons.assignment_outlined,
                onTap: home.openTasks > 0 ? onOpenTasks : null),
          ),
          const SizedBox(width: Gap.sm),
          Expanded(child: _Stat(value: home.doneTotal, label: 'All time', icon: Icons.emoji_events_outlined)),
        ]),
      ),
      if (home.openTasks > 0) ...[
        const SizedBox(height: Gap.md),
        Material(
          color: c.tint,
          borderRadius: BorderRadius.circular(14),
          child: ListTile(
            onTap: onOpenTasks,
            leading: const Icon(Icons.route_outlined),
            title: Text('${home.openTasks} task${home.openTasks == 1 ? '' : 's'} waiting for a route',
                style: TextStyle(fontWeight: FontWeight.w700, color: c.ink)),
            subtitle: const Text('The admin plans the route next. Open the list meanwhile.'),
            trailing: const Icon(Icons.chevron_right),
          ),
        ),
      ],
      const SizedBox(height: Gap.xl),
      Row(children: [
        Expanded(child: Text('Bins in the city', style: TextStyle(fontWeight: FontWeight.w800, fontSize: 16, color: c.ink))),
        if (home.bins.isNotEmpty)
          Text('$full of ${home.bins.length} need collection', style: TextStyle(color: c.muted, fontSize: 12.5)),
      ]),
      const SizedBox(height: Gap.sm),
      if (home.bins.isEmpty)
        Container(
          padding: const EdgeInsets.all(Gap.lg),
          decoration: BoxDecoration(color: c.canvas, borderRadius: BorderRadius.circular(14), border: Border.all(color: c.line)),
          child: Row(children: [
            Icon(Icons.delete_outline, color: c.muted),
            const SizedBox(width: Gap.md),
            Expanded(
              child: Text('No bins on the map yet. They appear here as soon as the admin adds one or a bin sensor registers itself.',
                  style: TextStyle(color: c.body)),
            ),
          ]),
        )
      else
        SizedBox(
          height: 132,
          child: ListView.separated(
            scrollDirection: Axis.horizontal,
            itemCount: byFill.length.clamp(0, 12),
            separatorBuilder: (_, _) => const SizedBox(width: Gap.sm),
            itemBuilder: (context, i) {
              final b = byFill[i];
              final km = dist.as(LengthUnit.Meter, me, b.point) / 1000;
              return _BinCard(bin: b, km: km, onTap: () => onBin(b));
            },
          ),
        ),
      if (home.bins.isNotEmpty) ...[
        const SizedBox(height: Gap.sm),
        Text('Fill levels are simulated unless a bin has a sensor.', style: TextStyle(color: c.muted, fontSize: 12)),
      ],
    ]);
  }
}

class _Stat extends StatelessWidget {
  const _Stat({required this.value, required this.label, required this.icon, this.onTap});
  final int value;
  final String label;
  final IconData icon;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final number = motionAllowed(context)
        ? TweenAnimationBuilder<double>(
            tween: Tween(begin: 0, end: value.toDouble()),
            duration: const Duration(milliseconds: 900),
            curve: Curves.easeOutCubic,
            builder: (_, v, _) => Text('${v.round()}', style: _numStyle(c)),
          )
        : Text('$value', style: _numStyle(c));
    return Material(
      color: c.canvas,
      borderRadius: BorderRadius.circular(14),
      child: InkWell(
        borderRadius: BorderRadius.circular(14),
        onTap: onTap,
        child: Container(
          padding: const EdgeInsets.fromLTRB(12, 10, 12, 12),
          decoration: BoxDecoration(borderRadius: BorderRadius.circular(14), border: Border.all(color: c.line)),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Icon(icon, size: 18, color: Theme.of(context).colorScheme.primary),
            const SizedBox(height: 6),
            number,
            Text(label, maxLines: 1, overflow: TextOverflow.ellipsis, style: TextStyle(fontSize: 12, color: c.muted)),
          ]),
        ),
      ),
    );
  }

  TextStyle _numStyle(Palette c) => TextStyle(fontSize: 24, fontWeight: FontWeight.w800, color: c.ink, height: 1.1);
}

class _BinCard extends StatelessWidget {
  const _BinCard({required this.bin, required this.km, required this.onTap});
  final MapBin bin;
  final double km;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return Material(
      color: c.canvas,
      borderRadius: BorderRadius.circular(16),
      child: InkWell(
        borderRadius: BorderRadius.circular(16),
        onTap: onTap,
        child: Container(
          width: 150,
          padding: const EdgeInsets.all(12),
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(16),
            border: Border.all(color: bin.full ? AppColors.danger.withValues(alpha: 0.6) : c.line),
          ),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Row(children: [
              _FillRing(fill: bin.fill, full: bin.full, size: 40),
              const Spacer(),
              Icon(bin.sensor ? Icons.sensors : Icons.auto_graph, size: 16, color: c.muted),
            ]),
            const Spacer(),
            Text(bin.code, style: TextStyle(fontWeight: FontWeight.w800, color: c.ink)),
            Text(bin.location, maxLines: 1, overflow: TextOverflow.ellipsis, style: TextStyle(fontSize: 12, color: c.body)),
            Text('${km.toStringAsFixed(1)} km away', style: TextStyle(fontSize: 12, color: c.muted)),
          ]),
        ),
      ),
    );
  }
}

class _FillRing extends StatelessWidget {
  const _FillRing({required this.fill, required this.full, required this.size});
  final double fill;
  final bool full;
  final double size;

  @override
  Widget build(BuildContext context) {
    final color = fillColor(fill, full: full);
    return SizedBox(
      width: size,
      height: size,
      child: Stack(alignment: Alignment.center, children: [
        SizedBox.expand(
          child: CircularProgressIndicator(value: fill / 100, strokeWidth: size / 10, color: color,
              backgroundColor: context.c.line),
        ),
        Text('${fill.round()}%', style: TextStyle(fontSize: size / 4, fontWeight: FontWeight.w800, color: context.c.ink)),
      ]),
    );
  }
}

/// "Swipe to go on duty", like the go-online slider of a ride app. Drag the knob right to go on duty and
/// left to go off; a tap does the same for screen readers and anyone who prefers it.
class SwipeToDuty extends StatefulWidget {
  const SwipeToDuty({super.key, required this.on, required this.busy, required this.onChanged});
  final bool on;
  final bool busy;
  final Future<void> Function(bool) onChanged;

  @override
  State<SwipeToDuty> createState() => _SwipeToDutyState();
}

class _SwipeToDutyState extends State<SwipeToDuty> {
  static const _h = 62.0, _knob = 52.0;
  double? _drag; // knob position while dragging

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return LayoutBuilder(builder: (context, box) {
      final max = box.maxWidth - _knob - 10;
      final x = (_drag ?? (widget.on ? max : 0)).clamp(0.0, max);
      final t = max == 0 ? 0.0 : x / max;
      final track = Color.lerp(c.canvas, AppColors.brand, t)!;

      return Semantics(
        toggled: widget.on,
        button: true,
        label: widget.on ? 'On duty. Double tap to go off duty' : 'Off duty. Double tap to go on duty',
        child: GestureDetector(
          onTap: widget.busy ? null : () => widget.onChanged(!widget.on),
          onHorizontalDragUpdate: widget.busy ? null : (d) => setState(() => _drag = x + d.delta.dx),
          onHorizontalDragEnd: widget.busy
              ? null
              : (_) {
                  final goOn = t > 0.5;
                  setState(() => _drag = null);
                  if (goOn != widget.on) widget.onChanged(goOn);
                },
          child: AnimatedContainer(
            duration: const Duration(milliseconds: 250),
            height: _h,
            decoration: BoxDecoration(
              color: track,
              borderRadius: BorderRadius.circular(_h / 2),
              border: Border.all(color: widget.on ? AppColors.brand : c.line),
            ),
            child: Stack(alignment: Alignment.centerLeft, children: [
              Center(
                child: Opacity(
                  opacity: (widget.on ? t : 1 - t).clamp(0.35, 1.0),
                  child: Text(
                    widget.on ? 'On duty  ·  swipe back to stop' : 'Swipe to go on duty  ›››',
                    style: TextStyle(
                      fontWeight: FontWeight.w800,
                      color: t > 0.5 ? Colors.white : c.body,
                      letterSpacing: 0.2,
                    ),
                  ),
                ),
              ),
              AnimatedPositioned(
                duration: _drag == null ? const Duration(milliseconds: 280) : Duration.zero,
                curve: Curves.easeOutBack,
                left: 5 + x,
                child: Container(
                  width: _knob,
                  height: _knob,
                  decoration: BoxDecoration(
                    color: AppColors.sun,
                    shape: BoxShape.circle,
                    boxShadow: const [BoxShadow(color: Color(0x40000000), blurRadius: 8, offset: Offset(0, 3))],
                  ),
                  child: widget.busy
                      ? const Padding(padding: EdgeInsets.all(15), child: CircularProgressIndicator(strokeWidth: 2.5, color: AppColors.night))
                      : Icon(widget.on ? Icons.local_shipping_rounded : Icons.power_settings_new_rounded,
                          color: AppColors.night),
                ),
              ),
            ]),
          ),
        ),
      );
    });
  }
}

/// The sheet when a route exists: the next bin to empty, with Navigate / Start / Emptied.
class _RouteSheet extends StatelessWidget {
  const _RouteSheet({required this.scroll, required this.next, required this.task, required this.rest,
      required this.route, required this.working, required this.onAction});
  final ScrollController scroll;
  final RouteStop next;
  final Task task;
  final List<RouteStop> rest;
  final DriverRoute route;
  final bool working;
  final void Function(String action) onAction;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final started = task.status == 'in_progress';
    final fill = next.dustbin?.fill ?? task.fillAtCreation;
    final kmLeft = [next, ...rest].fold<double>(0, (a, s) => a + s.legKm);

    return _Sheet(scroll: scroll, children: [
      Text(started ? 'Heading to' : 'Next stop · ${rest.length + 1} left · ${kmLeft.toStringAsFixed(1)} km',
          style: TextStyle(color: c.muted, fontWeight: FontWeight.w600)),
      const SizedBox(height: 4),
      Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Expanded(
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text(next.dustbin?.code ?? 'Dustbin',
                style: TextStyle(fontSize: 24, fontWeight: FontWeight.w800, letterSpacing: -0.4, color: c.ink)),
            const SizedBox(height: 2),
            Text(next.dustbin?.location ?? '', maxLines: 2, overflow: TextOverflow.ellipsis, style: TextStyle(color: c.body)),
          ]),
        ),
        const SizedBox(width: Gap.md),
        _FillRing(fill: fill, full: fill >= 80, size: 58),
      ]),
      const SizedBox(height: Gap.md),
      Wrap(spacing: Gap.sm, runSpacing: Gap.sm, children: [
        _Chip(Icons.straighten, '${next.legKm.toStringAsFixed(2)} km away'),
        _Chip(Icons.flag_outlined, 'Stop ${next.sequence} of ${route.stops.length}'),
        _Chip(Icons.priority_high, '${task.priority[0].toUpperCase()}${task.priority.substring(1)} priority'),
      ]),
      const SizedBox(height: Gap.lg),
      Row(children: [
        Expanded(
          child: OutlinedButton.icon(
            onPressed: () => openGoogleMaps(context, navigateToUrl(next.latitude, next.longitude)),
            icon: const Icon(Icons.navigation_outlined),
            label: const Text('Navigate'),
          ),
        ),
        const SizedBox(width: Gap.md),
        Expanded(
          child: FilledButton.icon(
            onPressed: working ? null : () => onAction(started ? 'complete' : 'start'),
            style: started ? FilledButton.styleFrom(backgroundColor: AppColors.sun, foregroundColor: AppColors.night) : null,
            icon: working
                ? const SizedBox(width: 18, height: 18, child: CircularProgressIndicator(strokeWidth: 2))
                : Icon(started ? Icons.check_circle_outline : Icons.play_arrow_rounded),
            label: Text(started ? 'Emptied' : 'Start'),
          ),
        ),
      ]),
      if (route.googleMapsUrl != null) ...[
        const SizedBox(height: Gap.sm),
        TextButton.icon(
          onPressed: () => openGoogleMaps(context, route.googleMapsUrl!),
          icon: const Icon(Icons.alt_route, size: 18),
          label: const Text('Open the whole route in Google Maps'),
        ),
      ],
      if (rest.isNotEmpty) ...[
        const SizedBox(height: Gap.md),
        Text('After that', style: TextStyle(color: c.muted, fontWeight: FontWeight.w600)),
        for (final s in rest)
          ListTile(
            contentPadding: EdgeInsets.zero,
            leading: CircleAvatar(
              radius: 16,
              backgroundColor: AppColors.sun,
              child: Text('${s.sequence}', style: const TextStyle(fontWeight: FontWeight.w800, color: AppColors.night)),
            ),
            title: Text(s.dustbin?.code ?? 'Dustbin', style: TextStyle(color: c.ink, fontWeight: FontWeight.w600)),
            subtitle: Text(s.dustbin?.location ?? '', maxLines: 1, overflow: TextOverflow.ellipsis),
            trailing: Text('${s.legKm.toStringAsFixed(1)} km', style: TextStyle(color: c.muted)),
          ),
      ],
    ]);
  }
}

class _Chip extends StatelessWidget {
  const _Chip(this.icon, this.text);
  final IconData icon;
  final String text;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
      decoration: BoxDecoration(color: c.canvas, borderRadius: BorderRadius.circular(999), border: Border.all(color: c.line)),
      child: Row(mainAxisSize: MainAxisSize.min, children: [
        Icon(icon, size: 15, color: c.muted),
        const SizedBox(width: 6),
        Text(text, style: TextStyle(fontSize: 12.5, fontWeight: FontWeight.w600, color: c.body)),
      ]),
    );
  }
}
