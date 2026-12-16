import 'package:material_ui/material_ui.dart';

import '../api.dart';
import '../models.dart';
import '../theme.dart';
import '../widgets.dart';

/// Report a vehicle breakdown, heavy traffic, road blockage or other problem.
/// The backend stores it, changes the driver's availability and alerts the admin,
/// who then moves the open tasks to another driver (with ML suggestions).
class EmergencyScreen extends StatefulWidget {
  const EmergencyScreen({super.key});

  @override
  State<EmergencyScreen> createState() => _EmergencyScreenState();
}

class _EmergencyScreenState extends State<EmergencyScreen> {
  String _type = 'vehicle_breakdown';
  final _description = TextEditingController();
  bool _sendLocation = true;
  bool _sending = false;
  late Future<List<Emergency>> _history;

  @override
  void initState() {
    super.initState();
    _history = _loadHistory();
  }

  Future<List<Emergency>> _loadHistory() async {
    final data = await Api.instance.get('/emergencies/my') as List;
    return [for (final e in data) Emergency.fromJson(e as Map<String, dynamic>)];
  }

  Future<void> _send() async {
    setState(() => _sending = true);
    final body = <String, dynamic>{
      'type': _type,
      if (_description.text.trim().isNotEmpty) 'description': _description.text.trim(),
    };
    if (_sendLocation) {
      try {
        final pos = await currentPosition();
        body['latitude'] = pos.latitude;
        body['longitude'] = pos.longitude;
      } catch (e) {
        if (mounted) showMessage(context, 'Sending without location: ${e.toString().replaceFirst('Exception: ', '')}');
      }
    }
    try {
      final res = await Api.instance.post('/emergencies', body) as Map<String, dynamic>;
      final affected = (res['affected_task_ids'] as List).length;
      _description.clear();
      if (mounted) {
        await showDialog<void>(
          context: context,
          builder: (c) => AlertDialog(
            icon: const Icon(Icons.check_circle, color: brandGreen, size: 40),
            title: const Text('Emergency reported'),
            content: Text('The admin has been notified.\n'
                'Your status is now: ${res['driver_availability']}.\n'
                '$affected open task(s) will be reassigned by the admin.'),
            actions: [FilledButton(onPressed: () => Navigator.pop(c), child: const Text('OK'))],
          ),
        );
      }
      setState(() => _history = _loadHistory());
    } on ApiException catch (e) {
      if (mounted) showMessage(context, e.message, error: true);
    } finally {
      if (mounted) setState(() => _sending = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return ListView(padding: const EdgeInsets.all(16), children: [
      Card(
        child: Padding(
          padding: const EdgeInsets.all(16),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            const Text('What happened?', style: TextStyle(fontWeight: FontWeight.bold, fontSize: 16)),
            const SizedBox(height: 8),
            RadioGroup<String>(
              groupValue: _type,
              onChanged: (v) => setState(() => _type = v!),
              child: Column(children: [
                for (final e in emergencyLabels.entries)
                  RadioListTile<String>(value: e.key, title: Text(e.value), dense: true, contentPadding: EdgeInsets.zero),
              ]),
            ),
            TextField(
              controller: _description,
              maxLength: 500,
              maxLines: 3,
              decoration: const InputDecoration(labelText: 'Details (optional)', border: OutlineInputBorder()),
            ),
            CheckboxListTile(
              value: _sendLocation,
              onChanged: (v) => setState(() => _sendLocation = v ?? false),
              title: const Text('Send my GPS location'),
              contentPadding: EdgeInsets.zero,
              controlAffinity: ListTileControlAffinity.leading,
            ),
            const SizedBox(height: 8),
            SizedBox(
              width: double.infinity,
              child: FilledButton.icon(
                style: FilledButton.styleFrom(backgroundColor: AppColors.danger),
                onPressed: _sending ? null : _send,
                icon: _sending
                    ? const SizedBox(width: 18, height: 18, child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white))
                    : const Icon(Icons.campaign),
                label: const Text('Report emergency'),
              ),
            ),
          ]),
        ),
      ),
      const SizedBox(height: 16),
      const Text('My reports', style: TextStyle(fontWeight: FontWeight.bold, fontSize: 16)),
      FutureBuilder<List<Emergency>>(
        future: _history,
        builder: (context, snap) {
          if (snap.connectionState != ConnectionState.done) {
            return const Padding(padding: EdgeInsets.all(16), child: Center(child: CircularProgressIndicator()));
          }
          if (snap.hasError) return ErrorView(snap.error.toString(), onRetry: () => setState(() => _history = _loadHistory()));
          if (snap.data!.isEmpty) return const EmptyView(Icons.verified_outlined, 'No emergencies reported.');
          return Column(children: [
            for (final e in snap.data!)
              ListTile(
                contentPadding: EdgeInsets.zero,
                leading: const Icon(Icons.warning_amber),
                title: Text(e.label),
                subtitle: Text('${formatDateTime(e.createdAt)}${e.description != null ? '\n${e.description}' : ''}'),
                trailing: Pill(e.status, color: statusColor(e.status)),
              ),
          ]);
        },
      ),
    ]);
  }
}
