import 'package:material_ui/material_ui.dart';

import '../api.dart';
import '../models.dart';
import '../widgets.dart';

class ProfileScreen extends StatefulWidget {
  const ProfileScreen({super.key, required this.onLogout});
  final Future<void> Function() onLogout;

  @override
  State<ProfileScreen> createState() => _ProfileScreenState();
}

class _ProfileScreenState extends State<ProfileScreen> {
  late Future<DriverProfile> _profile;
  bool _saving = false;

  @override
  void initState() {
    super.initState();
    _profile = _load();
  }

  Future<DriverProfile> _load() async =>
      DriverProfile.fromJson(await Api.instance.get('/drivers/me') as Map<String, dynamic>);

  void _refresh() => setState(() => _profile = _load());

  Future<void> _run(Future<void> Function() job, String done) async {
    setState(() => _saving = true);
    try {
      await job();
      if (mounted) showMessage(context, done);
      _refresh();
    } on ApiException catch (e) {
      if (mounted) showMessage(context, e.message, error: true);
    } catch (e) {
      if (mounted) showMessage(context, e.toString().replaceFirst('Exception: ', ''), error: true);
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  void _setOnDuty(bool on) => _run(
        () => Api.instance.patch('/drivers/me/availability', {'availability': on ? 'available' : 'unavailable'}),
        on ? 'You are on duty' : 'You are off duty',
      );

  void _shareLocation() => _run(() async {
        final pos = await currentPosition();
        await Api.instance.put('/drivers/me/location', {'latitude': pos.latitude, 'longitude': pos.longitude});
      }, 'Location updated. Your next route will start from here.');

  @override
  Widget build(BuildContext context) {
    return FutureBuilder<DriverProfile>(
      future: _profile,
      builder: (context, snap) {
        if (snap.connectionState != ConnectionState.done) return const Center(child: CircularProgressIndicator());
        if (snap.hasError) return ErrorView(snap.error.toString(), onRetry: _refresh);
        final p = snap.data!;
        return ListView(padding: const EdgeInsets.all(16), children: [
          Card(
            child: Padding(
              padding: const EdgeInsets.all(16),
              child: Row(children: [
                CircleAvatar(
                  radius: 28,
                  backgroundColor: brandGreen,
                  foregroundColor: Colors.white,
                  child: Text(p.name.isNotEmpty ? p.name[0] : '?', style: const TextStyle(fontSize: 24)),
                ),
                const SizedBox(width: 16),
                Expanded(
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Text(p.name, style: const TextStyle(fontSize: 18, fontWeight: FontWeight.bold)),
                    Text(p.code ?? ''),
                    const SizedBox(height: 4),
                    Pill(p.availability, color: statusColor(p.availability)),
                  ]),
                ),
              ]),
            ),
          ),
          Card(
            child: Column(children: [
              SwitchListTile(
                title: const Text('On duty'),
                subtitle: Text(p.availability == 'busy'
                    ? 'Busy because of an open emergency (the admin resolves it)'
                    : 'Only drivers on duty get new tasks'),
                value: p.availability == 'available',
                onChanged: _saving || p.availability == 'busy' ? null : _setOnDuty,
              ),
              ListTile(
                leading: const Icon(Icons.my_location),
                title: const Text('Share my location'),
                subtitle: Text(p.latitude != null
                    ? 'Last: ${p.latitude!.toStringAsFixed(5)}, ${p.longitude!.toStringAsFixed(5)}'
                    : 'Not shared yet'),
                trailing: const Icon(Icons.chevron_right),
                onTap: _saving ? null : _shareLocation,
              ),
            ]),
          ),
          Card(
            child: Column(children: [
              ListTile(leading: const Icon(Icons.local_shipping_outlined), title: const Text('Vehicle'), subtitle: Text(p.vehicle ?? 'None')),
              ListTile(leading: const Icon(Icons.phone_outlined), title: const Text('Phone'), subtitle: Text(p.phone ?? '-')),
              ListTile(leading: const Icon(Icons.assignment_outlined), title: const Text('Open tasks'), subtitle: Text('${p.workload}')),
              ListTile(
                leading: const Icon(Icons.trending_up),
                title: const Text('Completion rate'),
                subtitle: Text('${(p.completionRate * 100).toStringAsFixed(0)}%'),
              ),
            ]),
          ),
          Card(
            child: Column(children: [
              ListTile(
                leading: const Icon(Icons.password),
                title: const Text('Change password'),
                trailing: const Icon(Icons.chevron_right),
                onTap: () => showDialog<void>(context: context, builder: (_) => const _ChangePasswordDialog()),
              ),
              ListTile(
                leading: Icon(Icons.logout, color: Colors.red.shade700),
                title: Text('Log out', style: TextStyle(color: Colors.red.shade700)),
                onTap: widget.onLogout,
              ),
            ]),
          ),
          const SizedBox(height: 8),
          Text('Server: $apiUrl', textAlign: TextAlign.center, style: TextStyle(fontSize: 11, color: Colors.grey.shade500)),
        ]);
      },
    );
  }
}

class _ChangePasswordDialog extends StatefulWidget {
  const _ChangePasswordDialog();

  @override
  State<_ChangePasswordDialog> createState() => _ChangePasswordDialogState();
}

class _ChangePasswordDialogState extends State<_ChangePasswordDialog> {
  final _current = TextEditingController();
  final _new = TextEditingController();
  String? _error;
  bool _busy = false;

  Future<void> _save() async {
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await Api.instance.post('/auth/change-password', {'current_password': _current.text, 'new_password': _new.text});
      if (mounted) {
        Navigator.pop(context);
        showMessage(context, 'Password changed');
      }
    } on ApiException catch (e) {
      setState(() => _error = e.message);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return AlertDialog(
      title: const Text('Change password'),
      content: Column(mainAxisSize: MainAxisSize.min, children: [
        TextField(controller: _current, obscureText: true, decoration: const InputDecoration(labelText: 'Current password')),
        TextField(
          controller: _new,
          obscureText: true,
          decoration: const InputDecoration(labelText: 'New password', helperText: '8+ characters, upper and lower case letters and a digit'),
        ),
        if (_error != null) Padding(padding: const EdgeInsets.only(top: 8), child: Text(_error!, style: TextStyle(color: Colors.red.shade700))),
      ]),
      actions: [
        TextButton(onPressed: () => Navigator.pop(context), child: const Text('Cancel')),
        FilledButton(onPressed: _busy ? null : _save, child: const Text('Save')),
      ],
    );
  }
}
