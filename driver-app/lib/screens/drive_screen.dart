import 'package:latlong2/latlong.dart';
import 'package:material_ui/material_ui.dart';

import '../api.dart';
import '../models.dart';
import '../route_map.dart';
import '../theme.dart';
import '../widgets.dart';

/// Map-first home, like a ride-hailing driver app: the whole screen is the route map, and a sheet at the
/// bottom shows the next bin to empty with Navigate / Start / Emptied. Everything comes from the API:
/// the route the admin generated (/routes/my) and the driver's tasks (/tasks/my).
class DriveScreen extends StatefulWidget {
  const DriveScreen({super.key, required this.onOpenTasks});
  final VoidCallback onOpenTasks;

  @override
  State<DriveScreen> createState() => _DriveScreenState();
}

class _DriveData {
  _DriveData(this.route, this.tasks);
  final DriverRoute? route;
  final Map<int, Task> tasks; // open tasks by id
}

class _DriveScreenState extends State<DriveScreen> {
  late Future<_DriveData> _data;
  bool _working = false;

  @override
  void initState() {
    super.initState();
    _data = _load();
  }

  Future<_DriveData> _load() async {
    DriverRoute? route;
    try {
      route = DriverRoute.fromJson(
        await Api.instance.get('/routes/my') as Map<String, dynamic>,
      );
    } on ApiException catch (e) {
      if (e.statusCode != 404) rethrow; // 404 = no route generated yet
    }
    final list = await Api.instance.get('/tasks/my') as List;
    final tasks = {
      for (final t in list)
        (t as Map<String, dynamic>)['id'] as int: Task.fromJson(t),
    };
    return _DriveData(route, tasks);
  }

  Future<void> _refresh() async {
    final f = _load();
    setState(() => _data = f);
    await f.catchError((_) => _DriveData(null, {}));
  }

  Future<void> _act(Task t, String action) async {
    if (action == 'complete') {
      final ok = await showDialog<bool>(
        context: context,
        builder: (c) => AlertDialog(
          title: const Text('Bin emptied?'),
          content: Text(
            'Confirm that ${t.dustbin?.code ?? 'this dustbin'} has been emptied.',
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(c, false),
              child: const Text('Cancel'),
            ),
            FilledButton(
              onPressed: () => Navigator.pop(c, true),
              child: const Text('Yes, emptied'),
            ),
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

  @override
  Widget build(BuildContext context) {
    return FutureBuilder<_DriveData>(
      future: _data,
      builder: (context, snap) {
        if (snap.connectionState != ConnectionState.done) {
          return const Center(child: CircularProgressIndicator());
        }
        if (snap.hasError) {
          return SafeArea(child: ErrorView(snap.error.toString(), onRetry: _refresh));
        }
        final d = snap.data!;
        final route = d.route;
        // stops of the route whose task is still open, in route order
        final open = [
          for (final s in route?.stops ?? <RouteStop>[])
            if (d.tasks.containsKey(s.taskId)) s,
        ];
        if (route == null || open.isEmpty) return _noRoute(d.tasks.length);
        return _map(route, open, d.tasks);
      },
    );
  }

  Widget _noRoute(int openTasks) {
    final c = context.c;
    return SafeArea(
      child: RefreshIndicator(
        onRefresh: _refresh,
        child: ListView(
          padding: const EdgeInsets.all(Gap.xl),
          children: [
            const SizedBox(height: 60),
            Icon(Icons.route_outlined, size: 56, color: c.muted),
            const SizedBox(height: Gap.lg),
            Text(
              openTasks == 0 ? 'No bins to empty right now' : 'No route yet',
              textAlign: TextAlign.center,
              style: Theme.of(context).textTheme.titleLarge
                  ?.copyWith(fontWeight: FontWeight.w800),
            ),
            const SizedBox(height: Gap.sm),
            Text(
              openTasks == 0
                  ? 'When a bin fills up and the admin assigns it to you, your route shows up here.'
                  : 'You have $openTasks open task${openTasks == 1 ? '' : 's'}. The admin generates the route next.',
              textAlign: TextAlign.center,
              style: TextStyle(color: c.body),
            ),
            const SizedBox(height: Gap.xl),
            OutlinedButton.icon(
              onPressed: _refresh,
              icon: const Icon(Icons.refresh),
              label: const Text('Refresh'),
            ),
            if (openTasks > 0) ...[
              const SizedBox(height: Gap.sm),
              TextButton(
                onPressed: widget.onOpenTasks,
                child: const Text('See my tasks'),
              ),
            ],
          ],
        ),
      ),
    );
  }

  Widget _map(DriverRoute route, List<RouteStop> open, Map<int, Task> tasks) {
    final start = LatLng(route.startLat, route.startLng);
    final line = route.path.isNotEmpty
        ? [for (final p in route.path) LatLng(p[0], p[1])]
        : [
            start,
            for (final s in route.stops) LatLng(s.latitude, s.longitude),
            start,
          ];
    final next = open.first;
    final task = tasks[next.taskId]!;
    final kmLeft = open.fold<double>(0, (a, s) => a + s.legKm);

    return Stack(
      children: [
        Positioned.fill(
          child: RouteMap(
            start: start,
            stops: [
              for (final s in open)
                RouteMapStop(LatLng(s.latitude, s.longitude), '${s.sequence}'),
            ],
            line: line,
          ),
        ),
        // floating top bar
        Positioned(
          top: 0,
          left: 0,
          right: 0,
          child: SafeArea(
            child: Padding(
              padding: const EdgeInsets.fromLTRB(Gap.lg, Gap.sm, Gap.lg, 0),
              child: Row(
                children: [
                  _Pill(
                    child: Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Container(
                          width: 8,
                          height: 8,
                          decoration: const BoxDecoration(
                            color: AppColors.sun,
                            shape: BoxShape.circle,
                          ),
                        ),
                        const SizedBox(width: 8),
                        Text(
                          '${open.length} stop${open.length == 1 ? '' : 's'} · ${kmLeft.toStringAsFixed(1)} km',
                          style: const TextStyle(
                            fontWeight: FontWeight.w700,
                            color: Colors.white,
                          ),
                        ),
                      ],
                    ),
                  ),
                  const Spacer(),
                  _Pill(
                    padding: EdgeInsets.zero,
                    child: IconButton(
                      onPressed: _refresh,
                      tooltip: 'Refresh',
                      icon: const Icon(Icons.refresh, color: Colors.white),
                    ),
                  ),
                ],
              ),
            ),
          ),
        ),
        DraggableScrollableSheet(
          initialChildSize: 0.34,
          minChildSize: 0.2,
          maxChildSize: 0.8,
          snap: true,
          builder: (context, scroll) => _Sheet(
            scroll: scroll,
            next: next,
            task: task,
            rest: open.skip(1).toList(),
            route: route,
            working: _working,
            onAction: (a) => _act(task, a),
          ),
        ),
      ],
    );
  }
}

class _Pill extends StatelessWidget {
  const _Pill({
    required this.child,
    this.padding = const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
  });
  final Widget child;
  final EdgeInsets padding;

  @override
  Widget build(BuildContext context) => Container(
    padding: padding,
    decoration: BoxDecoration(
      color: AppColors.night.withValues(alpha: 0.92),
      borderRadius: BorderRadius.circular(999),
      boxShadow: const [
        BoxShadow(
          color: Color(0x40000000),
          blurRadius: 12,
          offset: Offset(0, 4),
        ),
      ],
    ),
    child: child,
  );
}

class _Sheet extends StatelessWidget {
  const _Sheet({
    required this.scroll,
    required this.next,
    required this.task,
    required this.rest,
    required this.route,
    required this.working,
    required this.onAction,
  });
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
    final fillColor = fill >= 80
        ? AppColors.danger
        : (fill >= 50 ? const Color(0xFFF59E0B) : const Color(0xFF38BDF8));

    return Container(
      decoration: BoxDecoration(
        color: c.surface,
        borderRadius: const BorderRadius.vertical(top: Radius.circular(24)),
        boxShadow: const [
          BoxShadow(
            color: Color(0x33000000),
            blurRadius: 24,
            offset: Offset(0, -4),
          ),
        ],
      ),
      child: ListView(
        controller: scroll,
        padding: const EdgeInsets.fromLTRB(Gap.lg, Gap.sm, Gap.lg, Gap.xl),
        children: [
          Center(
            child: Container(
              width: 40,
              height: 4,
              margin: const EdgeInsets.only(bottom: Gap.md),
              decoration: BoxDecoration(
                color: c.line,
                borderRadius: BorderRadius.circular(2),
              ),
            ),
          ),
          Text(
            started ? 'Heading to' : 'Next stop',
            style: TextStyle(color: c.muted, fontWeight: FontWeight.w600),
          ),
          const SizedBox(height: 4),
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      next.dustbin?.code ?? 'Dustbin',
                      style: TextStyle(
                        fontSize: 24,
                        fontWeight: FontWeight.w800,
                        letterSpacing: -0.4,
                        color: c.ink,
                      ),
                    ),
                    const SizedBox(height: 2),
                    Text(
                      next.dustbin?.location ?? '',
                      maxLines: 2,
                      overflow: TextOverflow.ellipsis,
                      style: TextStyle(color: c.body),
                    ),
                  ],
                ),
              ),
              const SizedBox(width: Gap.md),
              // fill gauge
              SizedBox(
                width: 58,
                height: 58,
                child: Stack(
                  alignment: Alignment.center,
                  children: [
                    SizedBox.expand(
                      child: CircularProgressIndicator(
                        value: fill / 100,
                        strokeWidth: 6,
                        color: fillColor,
                        backgroundColor: c.line,
                      ),
                    ),
                    Text(
                      '${fill.round()}%',
                      style: TextStyle(
                        fontWeight: FontWeight.w800,
                        color: c.ink,
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ),
          const SizedBox(height: Gap.md),
          Wrap(
            spacing: Gap.sm,
            runSpacing: Gap.sm,
            children: [
              _Chip(
                Icons.straighten,
                '${next.legKm.toStringAsFixed(2)} km away',
              ),
              _Chip(
                Icons.flag_outlined,
                'Stop ${next.sequence} of ${route.stops.length}',
              ),
              _Chip(
                Icons.priority_high,
                '${task.priority[0].toUpperCase()}${task.priority.substring(1)} priority',
              ),
            ],
          ),
          const SizedBox(height: Gap.lg),
          Row(
            children: [
              Expanded(
                child: OutlinedButton.icon(
                  onPressed: () => openGoogleMaps(
                    context,
                    navigateToUrl(next.latitude, next.longitude),
                  ),
                  icon: const Icon(Icons.navigation_outlined),
                  label: const Text('Navigate'),
                ),
              ),
              const SizedBox(width: Gap.md),
              Expanded(
                child: FilledButton.icon(
                  onPressed: working
                      ? null
                      : () => onAction(started ? 'complete' : 'start'),
                  style: started
                      ? FilledButton.styleFrom(
                          backgroundColor: AppColors.sun,
                          foregroundColor: AppColors.night,
                        )
                      : null,
                  icon: working
                      ? const SizedBox(
                          width: 18,
                          height: 18,
                          child: CircularProgressIndicator(strokeWidth: 2),
                        )
                      : Icon(
                          started
                              ? Icons.check_circle_outline
                              : Icons.play_arrow_rounded,
                        ),
                  label: Text(started ? 'Emptied' : 'Start'),
                ),
              ),
            ],
          ),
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
            Text(
              'After that',
              style: TextStyle(color: c.muted, fontWeight: FontWeight.w600),
            ),
            for (final s in rest)
              ListTile(
                contentPadding: EdgeInsets.zero,
                leading: CircleAvatar(
                  radius: 16,
                  backgroundColor: c.tint,
                  child: Text(
                    '${s.sequence}',
                    style: TextStyle(
                      fontWeight: FontWeight.w700,
                      color: Theme.of(context).colorScheme.primary,
                    ),
                  ),
                ),
                title: Text(
                  s.dustbin?.code ?? 'Dustbin',
                  style: TextStyle(color: c.ink, fontWeight: FontWeight.w600),
                ),
                subtitle: Text(
                  s.dustbin?.location ?? '',
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                ),
                trailing: Text(
                  '${s.legKm.toStringAsFixed(1)} km',
                  style: TextStyle(color: c.muted),
                ),
              ),
          ],
        ],
      ),
    );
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
      decoration: BoxDecoration(
        color: c.canvas,
        borderRadius: BorderRadius.circular(999),
        border: Border.all(color: c.line),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(icon, size: 15, color: c.muted),
          const SizedBox(width: 6),
          Text(
            text,
            style: TextStyle(
              fontSize: 12.5,
              fontWeight: FontWeight.w600,
              color: c.body,
            ),
          ),
        ],
      ),
    );
  }
}
