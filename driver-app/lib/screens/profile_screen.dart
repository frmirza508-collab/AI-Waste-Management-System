import 'package:material_ui/material_ui.dart';

import '../api.dart';
import '../fx.dart';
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
            // hero: who is signed in, on the same street as the login screen; drag it to tilt
            Reveal(
              child: SizedBox(
                height: 196,
                child: Tilt3D(
                  maxAngle: 0.12,
                  builder: (context, tilt) => ClipRRect(
                    borderRadius: BorderRadius.circular(20),
                    child: Stack(fit: StackFit.expand, children: [
                      Opacity(opacity: 0.9, child: CityScene(tilt: tilt * 12)),
                      const DecoratedBox(
                        decoration: BoxDecoration(
                          gradient: LinearGradient(
                            begin: Alignment.topCenter,
                            end: Alignment.bottomCenter,
                            colors: [Color(0xF20A1530), Color(0x660A1530), Color(0x000A1530)],
                            stops: [0, 0.55, 1],
                          ),
                        ),
                      ),
                      Padding(
                        padding: const EdgeInsets.all(Gap.lg),
                        child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
                          Container(
                            padding: const EdgeInsets.all(2.5),
                            decoration: const BoxDecoration(color: AppColors.sun, shape: BoxShape.circle),
                            child: CircleAvatar(
                              radius: 25,
                              backgroundColor: AppColors.night,
                              foregroundColor: Colors.white,
                              child: Text(_initials(p.name), style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w700)),
                            ),
                          ),
                          const SizedBox(width: Gap.md),
                          Expanded(
                            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                              Text(p.name,
                                  style: const TextStyle(color: Colors.white, fontSize: 19, fontWeight: FontWeight.w800, letterSpacing: -0.3)),
                              const SizedBox(height: 2),
                              Text(email, style: const TextStyle(color: Color(0xCCBFDBFE), fontSize: 13), overflow: TextOverflow.ellipsis),
                              if (p.code != null) ...[
                                const SizedBox(height: Gap.sm),
                                Container(
                                  padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                                  decoration: BoxDecoration(color: const Color(0x33FACC15), borderRadius: BorderRadius.circular(6)),
                                  child: Text(p.code!,
                                      style: const TextStyle(
                                          color: AppColors.sunSoft, fontFamily: 'monospace', fontSize: 12.5, fontWeight: FontWeight.w700)),
                                ),
                              ],
                            ]),
                          ),
                        ]),
                      ),
                    ]),
                  ),
                ),
              ),
            ),

            // availability: the main Sprint 1 action, a big switch that answers with colour and motion
            const SizedBox(height: Gap.lg),
            Reveal(
              delay: const Duration(milliseconds: 90),
              child: _DutySwitch(
                onDuty: onDuty,
                busy: busy,
                saving: _saving,
                onChanged: _setOnDuty,
              ),
            ),

            Reveal(delay: const Duration(milliseconds: 160), child: Section(title: 'Details', children: [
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
            ])),

            Reveal(delay: const Duration(milliseconds: 230), child: Section(title: 'Account', children: [
              ValueListenableBuilder<ThemeMode>(
                valueListenable: ThemeController.instance,
                builder: (context, mode, _) => SwitchListTile(
                  secondary: Icon(context.isDark ? Icons.dark_mode_outlined : Icons.light_mode_outlined),
                  title: const Text('Night mode'),
                  subtitle: Text(mode == ThemeMode.system ? 'Following the phone' : (mode == ThemeMode.dark ? 'On' : 'Off')),
                  value: context.isDark,
                  onChanged: (on) => ThemeController.instance.set(on ? ThemeMode.dark : ThemeMode.light),
                ),
              ),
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
            ])),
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
      subtitle: Text(value, style: TextStyle(fontSize: 15, color: context.c.ink)),
    );
  }
}

/// Big on-duty switch: the whole card changes colour and the knob slides, so the state is obvious at a glance.
class _DutySwitch extends StatelessWidget {
  const _DutySwitch({required this.onDuty, required this.busy, required this.saving, required this.onChanged});
  final bool onDuty;
  final bool busy;
  final bool saving;
  final ValueChanged<bool> onChanged;

  @override
  Widget build(BuildContext context) {
    const dur = Duration(milliseconds: 380);
    final enabled = !saving && !busy;
    final title = onDuty ? 'On duty' : busy ? 'Busy' : 'Off duty';
    final text = busy
        ? 'Set by the system during an open emergency. The admin will clear it.'
        : onDuty
            ? 'You can receive collection tasks.'
            : 'Switch on when you start your shift.';
    return Semantics(
      toggled: onDuty,
      enabled: enabled,
      label: 'On duty',
      child: GestureDetector(
        onTap: enabled ? () => onChanged(!onDuty) : null,
        child: AnimatedContainer(
          duration: dur,
          curve: Curves.easeOutCubic,
          padding: const EdgeInsets.all(Gap.lg),
          decoration: BoxDecoration(
            color: onDuty ? AppColors.brand : context.c.surface,
            borderRadius: BorderRadius.circular(18),
            border: Border.all(color: onDuty ? AppColors.brand : context.c.line),
            boxShadow: onDuty
                ? const [BoxShadow(color: Color(0x551D4ED8), blurRadius: 24, offset: Offset(0, 10))]
                : const [],
          ),
          child: Row(children: [
            Expanded(
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                AnimatedDefaultTextStyle(
                  duration: dur,
                  style: TextStyle(
                      fontSize: 20, fontWeight: FontWeight.w800, letterSpacing: -0.3, color: onDuty ? Colors.white : context.c.ink),
                  child: Text(title),
                ),
                const SizedBox(height: 2),
                AnimatedDefaultTextStyle(
                  duration: dur,
                  style: TextStyle(fontSize: 13.5, height: 1.35, color: onDuty ? const Color(0xE6DBEAFE) : context.c.body),
                  child: Text(text),
                ),
              ]),
            ),
            const SizedBox(width: Gap.md),
            AnimatedContainer(
              duration: dur,
              curve: Curves.easeOutBack,
              width: 64,
              height: 36,
              padding: const EdgeInsets.all(4),
              decoration: BoxDecoration(
                color: onDuty ? const Color(0x40FFFFFF) : context.c.line,
                borderRadius: BorderRadius.circular(18),
              ),
              alignment: onDuty ? Alignment.centerRight : Alignment.centerLeft,
              child: Container(
                width: 28,
                height: 28,
                decoration: BoxDecoration(
                  color: onDuty ? AppColors.sun : Colors.white,
                  shape: BoxShape.circle,
                  boxShadow: const [BoxShadow(color: Color(0x33000000), blurRadius: 4, offset: Offset(0, 1))],
                ),
                child: saving
                    ? const Padding(padding: EdgeInsets.all(7), child: CircularProgressIndicator(strokeWidth: 2))
                    : Icon(onDuty ? Icons.local_shipping : Icons.power_settings_new,
                        size: 16, color: onDuty ? AppColors.night : context.c.muted),
              ),
            ),
          ]),
        ),
      ),
    );
  }
}
