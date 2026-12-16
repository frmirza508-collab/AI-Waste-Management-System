import 'package:material_ui/material_ui.dart';

import '../api.dart';
import '../models.dart';
import '../theme.dart';
import '../widgets.dart';

class TasksScreen extends StatefulWidget {
  const TasksScreen({super.key});

  @override
  State<TasksScreen> createState() => _TasksScreenState();
}

class _TasksScreenState extends State<TasksScreen> {
  late Future<List<Task>> _tasks;
  bool _showDone = false;
  int? _working; // task id while a button request is running

  @override
  void initState() {
    super.initState();
    _tasks = _load();
  }

  Future<List<Task>> _load() async {
    final data = await Api.instance.get('/tasks/my?include_closed=$_showDone') as List;
    return [for (final t in data) Task.fromJson(t as Map<String, dynamic>)];
  }

  Future<void> _refresh() async {
    final f = _load();
    setState(() => _tasks = f);
    await f;
  }

  Future<void> _action(Task t, String action) async {
    if (action == 'complete') {
      final ok = await showDialog<bool>(
        context: context,
        builder: (c) => AlertDialog(
          title: const Text('Complete task?'),
          content: Text('Confirm that dustbin ${t.dustbin?.code} has been emptied.'),
          actions: [
            TextButton(onPressed: () => Navigator.pop(c, false), child: const Text('Cancel')),
            FilledButton(onPressed: () => Navigator.pop(c, true), child: const Text('Yes, emptied')),
          ],
        ),
      );
      if (ok != true) return;
    }
    setState(() => _working = t.id);
    try {
      await Api.instance.post('/tasks/${t.id}/$action');
      if (mounted) showMessage(context, action == 'start' ? 'Task #${t.id} started' : 'Task #${t.id} completed');
      await _refresh();
    } on ApiException catch (e) {
      if (mounted) showMessage(context, e.message, error: true);
    } finally {
      if (mounted) setState(() => _working = null);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Column(children: [
      SwitchListTile(
        title: const Text('Show completed tasks'),
        value: _showDone,
        onChanged: (v) {
          _showDone = v;
          _refresh();
        },
      ),
      Expanded(
        child: FutureBuilder<List<Task>>(
          future: _tasks,
          builder: (context, snap) {
            if (snap.connectionState != ConnectionState.done) {
              return const Center(child: CircularProgressIndicator());
            }
            if (snap.hasError) return ErrorView(snap.error.toString(), onRetry: _refresh);
            final tasks = snap.data!;
            return RefreshIndicator(
              onRefresh: _refresh,
              child: tasks.isEmpty
                  ? ListView(children: const [
                      SizedBox(height: 80),
                      EmptyView(Icons.inbox_outlined, 'No tasks assigned to you right now.\nPull down to refresh.'),
                    ])
                  : ListView.builder(
                      padding: const EdgeInsets.fromLTRB(12, 0, 12, 12),
                      itemCount: tasks.length,
                      itemBuilder: (_, i) => _taskCard(tasks[i]),
                    ),
            );
          },
        ),
      ),
    ]);
  }

  Widget _taskCard(Task t) {
    final bin = t.dustbin;
    final busy = _working == t.id;
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(14),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Row(children: [
            Expanded(
              child: Text('${bin?.code ?? 'Dustbin'}  ·  Task #${t.id}',
                  style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 16)),
            ),
            Pill(t.priority, color: priorityColor(t.priority)),
            const SizedBox(width: 6),
            Pill(t.status.replaceAll('_', ' '), color: statusColor(t.status)),
          ]),
          const SizedBox(height: 6),
          Text(bin?.location ?? '-', style: TextStyle(color: context.c.body)),
          const SizedBox(height: 8),
          if (bin != null) ...[
            LinearProgressIndicator(
              value: bin.fill / 100,
              minHeight: 8,
              borderRadius: BorderRadius.circular(4),
              color: bin.fill >= 80 ? AppColors.danger : (bin.fill >= 50 ? AppColors.warning : AppColors.brand),
            ),
            const SizedBox(height: 4),
            Text('Fill level: ${bin.fill.toStringAsFixed(0)}%', style: const TextStyle(fontSize: 12)),
          ],
          Text('Assigned: ${formatDateTime(t.assignedAt)}', style: const TextStyle(fontSize: 12)),
          if (t.completedAt != null) Text('Completed: ${formatDateTime(t.completedAt)}', style: const TextStyle(fontSize: 12)),
          if (t.status == 'assigned' || t.status == 'in_progress') ...[
            const SizedBox(height: 10),
            Wrap(spacing: 8, runSpacing: 8, children: [
              if (bin != null && bin.hasGps)
                OutlinedButton.icon(
                  onPressed: () => openGoogleMaps(context, navigateToUrl(bin.latitude!, bin.longitude!)),
                  icon: const Icon(Icons.navigation_outlined),
                  label: const Text('Navigate'),
                ),
              if (t.status == 'assigned')
                FilledButton.tonalIcon(
                  onPressed: busy ? null : () => _action(t, 'start'),
                  icon: const Icon(Icons.play_arrow),
                  label: const Text('Start'),
                ),
              FilledButton.icon(
                onPressed: busy ? null : () => _action(t, 'complete'),
                icon: const Icon(Icons.check),
                label: const Text('Complete'),
              ),
            ]),
          ],
        ]),
      ),
    );
  }
}
