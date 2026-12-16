import 'package:material_ui/material_ui.dart';

import '../api.dart';
import '../models.dart';
import '../theme.dart';
import '../widgets.dart';
import 'change_password_screen.dart';

/// Home tab (Sprint 1): the driver's own profile, the on-duty switch, change password and log out.
class ProfileScreen extends StatefulWidget {
  const ProfileScreen({super.key, required this.onLogout});
  final Future<void> Function() onLogout;

  @override
  State<ProfileScreen> createState() => _ProfileScreenState();
}

class _ProfileScreenState extends State<ProfileScreen> {
  late Future<(DriverProfile, String)> _profile;
  bool _saving = false;

  @override
  void initState() {
    super.initState();
    _profile = _load();
  }

  Future<(DriverProfile, String)> _load() async {
    final results = await Future.wait([Api.instance.get('/drivers/me'), Api.instance.get('/auth/me')]);
    final account = results[1] as Map<String, dynamic>;
    return (DriverProfile.fromJson(results[0] as Map<String, dynamic>), account['email'] as String);
  }

  Future<void> _refresh() async {
    final next = _load();
    setState(() => _profile = next);
    await next.catchError((_) => (null as dynamic));
  }

  Future<void> _run(Future<void> Function() job, String done) async {
    setState(() => _saving = true);
    try {
      await job();
      if (mounted) showMessage(context, done);
      await _refresh();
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
      }, 'Location updated');

  Future<void> _confirmLogout() async {
    final ok = await showDialog<bool>(
      context: context,
      builder: (c) => AlertDialog(
        title: const Text('Log out?'),
        content: const Text('You will need your email and password to sign in again.'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(c, false), child: const Text('Cancel')),
          TextButton(
            onPressed: () => Navigator.pop(c, true),
            style: TextButton.styleFrom(foregroundColor: AppColors.danger),
            child: const Text('Log out'),
          ),
        ],
      ),
    );
    if (ok == true) await widget.onLogout();
  }

  @override
  Widget build(BuildContext context) {
    return FutureBuilder<(DriverProfile, String)>(
      future: _profile,
      builder: (context, snap) {
        if (snap.connectionState != ConnectionState.done) {
          return const Center(child: CircularProgressIndicator(semanticsLabel: 'Loading profile'));
        }
        if (snap.hasError) return ErrorView(snap.error.toString(), onRetry: _refresh);
        final (p, email) = snap.data!;
        final onDuty = p.availability == 'available';
        final busy = p.availability == 'busy';
        return RefreshIndicator(
          onRefresh: _refresh,
          child: ListView(padding: const EdgeInsets.fromLTRB(Gap.lg, Gap.lg, Gap.lg, Gap.xxl), children: [
            // identity
            Card(
              child: Padding(
                padding: const EdgeInsets.all(Gap.lg),
                child: Row(children: [
                  CircleAvatar(
                    radius: 26,
                    backgroundColor: AppColors.brandTint,
                    foregroundColor: AppColors.brandDark,
                    child: Text(_initials(p.name), style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w600)),
                  ),
                  const SizedBox(width: Gap.lg),
                  Expanded(
                    child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      Text(p.name, style: Theme.of(context).textTheme.titleMedium),
                      const SizedBox(height: 2),
                      Text(email, style: Theme.of(context).textTheme.bodySmall, overflow: TextOverflow.ellipsis),
                      if (p.code != null) ...[
                        const SizedBox(height: Gap.xs),
                        Text(p.code!, style: const TextStyle(fontFamily: 'monospace', fontSize: 13, fontWeight: FontWeight.w600)),
                      ],
                    ]),
                  ),
                ]),
              ),
            ),

            // availability: the main Sprint 1 action
            const SizedBox(height: Gap.lg),
            Card(
              color: onDuty ? AppColors.brandTint : null,
              shape: RoundedRectangleBorder(
                borderRadius: BorderRadius.circular(8),
                side: BorderSide(color: onDuty ? const Color(0xFFA7F3D0) : AppColors.line),
              ),
              child: SwitchListTile(
                contentPadding: const EdgeInsets.symmetric(horizontal: Gap.lg, vertical: Gap.xs),
                title: Text(onDuty ? 'On duty' : busy ? 'Busy' : 'Off duty',
                    style: const TextStyle(fontWeight: FontWeight.w600, fontSize: 16)),
                subtitle: Text(busy
                    ? 'Set by the system during an open emergency. The admin will clear it.'
                    : onDuty
                        ? 'You can receive collection tasks.'
                        : 'Switch on when you start your shift.'),
                value: onDuty,
                onChanged: _saving || busy ? null : _setOnDuty,
              ),
            ),

            Section(title: 'Details', children: [
              _Info(icon: Icons.phone_outlined, label: 'Phone', value: p.phone ?? 'Not set'),
              _Info(icon: Icons.local_shipping_outlined, label: 'Vehicle', value: p.vehicle ?? 'No vehicle assigned'),
              ListTile(
                leading: const Icon(Icons.my_location_outlined),
                title: const Text('Share my location'),
                subtitle: Text(p.latitude != null
                    ? 'Last shared: ${p.latitude!.toStringAsFixed(5)}, ${p.longitude!.toStringAsFixed(5)}'
                    : 'Not shared yet'),
                trailing: const Icon(Icons.chevron_right),
                onTap: _saving ? null : _shareLocation,
              ),
            ]),

            Section(title: 'Account', children: [
              ListTile(
                leading: const Icon(Icons.lock_outline),
                title: const Text('Change password'),
                trailing: const Icon(Icons.chevron_right),
                onTap: () => Navigator.push(context, MaterialPageRoute(builder: (_) => const ChangePasswordScreen())),
              ),
              ListTile(
                leading: const Icon(Icons.logout, color: AppColors.danger),
                title: const Text('Log out', style: TextStyle(color: AppColors.danger, fontWeight: FontWeight.w500)),
                onTap: _confirmLogout,
              ),
            ]),
            const SizedBox(height: Gap.lg),
            Text('Server: $apiUrl', textAlign: TextAlign.center, style: Theme.of(context).textTheme.bodySmall),
          ]),
        );
      },
    );
  }
}

String _initials(String name) =>
    name.trim().split(RegExp(r'\s+')).where((s) => s.isNotEmpty).take(2).map((s) => s[0].toUpperCase()).join();

class _Info extends StatelessWidget {
  const _Info({required this.icon, required this.label, required this.value});
  final IconData icon;
  final String label;
  final String value;

  @override
  Widget build(BuildContext context) {
    return ListTile(
      leading: Icon(icon),
      title: Text(label, style: Theme.of(context).textTheme.bodySmall),
      subtitle: Text(value, style: const TextStyle(fontSize: 15, color: AppColors.ink)),
    );
  }
}
