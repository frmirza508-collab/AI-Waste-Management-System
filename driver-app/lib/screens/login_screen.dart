import 'package:material_ui/material_ui.dart';

import '../api.dart';
import '../fx.dart';
import '../theme.dart';
import '../widgets.dart';
import 'forgot_password_screen.dart';
import 'register_screen.dart';

/// What each login-rule failure means for the driver (decision table: 401, then suspended, then role).
const _loginHints = {
  'Account suspended': ('Account suspended', 'Your account has been suspended. Contact the admin office to reactivate it.'),
  'Access denied': ('Access denied', 'This is not a driver account. Admins sign in on the web dashboard.'),
  'Account waiting for admin approval': ('Waiting for approval', 'The admin has not approved your registration yet.'),
};

class LoginScreen extends StatefulWidget {
  const LoginScreen({super.key, required this.onLoggedIn});
  final VoidCallback onLoggedIn;

  @override
  State<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends State<LoginScreen> {
  final _form = GlobalKey<FormState>();
  final _email = TextEditingController();
  final _password = TextEditingController();
  bool _busy = false;
  String? _errorTitle;
  String? _error;

  Future<void> _submit() async {
    if (!_form.currentState!.validate()) return;
    setState(() {
      _busy = true;
      _error = null;
      _errorTitle = null;
    });
    try {
      // POST /auth/login with interface "driver"
      await Api.instance.login(_email.text.trim(), _password.text);
      widget.onLoggedIn();
    } on ApiException catch (e) {
      final hint = _loginHints[e.message];
      setState(() {
        _errorTitle = hint?.$1;
        _error = hint?.$2 ?? e.message;
      });
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _openRegister() async {
    final email = await Navigator.push<String>(context, MaterialPageRoute(builder: (_) => const RegisterScreen()));
    if (email != null) {
      _email.text = email;
      setState(() => _error = null);
    }
  }

  Future<void> _openForgot() async {
    final done = await Navigator.push<bool>(
        context, MaterialPageRoute(builder: (_) => ForgotPasswordScreen(initialEmail: _email.text.trim())));
    if (done == true && mounted) showMessage(context, 'Password updated. Sign in with your new password.');
  }

  Future<void> _openServerSettings() async {
    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      showDragHandle: true,
      builder: (_) => const _ServerSheet(),
    );
    setState(() {});
  }

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    final short = MediaQuery.sizeOf(context).height < 640;
    return Scaffold(
      backgroundColor: AppColors.night,
      body: Column(children: [
        // hero: the street, which tilts in 3D when dragged
        SizedBox(
          height: short ? 230 : 300,
          child: Tilt3D(
            builder: (context, tilt) => Stack(fit: StackFit.expand, children: [
              CityScene(tilt: tilt * 14),
              SafeArea(
                bottom: false,
                child: Padding(
                  padding: const EdgeInsets.fromLTRB(Gap.xl, Gap.md, Gap.sm, 0),
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Row(children: [
                      const Expanded(child: BrandMark(onDark: true)),
                      IconButton(
                        tooltip: 'Server settings',
                        color: Colors.white70,
                        icon: const Icon(Icons.dns_outlined),
                        onPressed: _busy ? null : _openServerSettings,
                      ),
                    ]),
                    const SizedBox(height: Gap.lg),
                    Reveal(
                      child: Text('Bins emptied\nbefore they overflow.',
                          style: t.headlineSmall?.copyWith(color: Colors.white, fontSize: short ? 24 : 28, height: 1.08)),
                    ),
                  ]),
                ),
              ),
            ]),
          ),
        ),
        // the form slides up over the street
        Expanded(
          child: Reveal(
            delay: const Duration(milliseconds: 120),
            offset: 60,
            child: Container(
              width: double.infinity,
              decoration: BoxDecoration(
                color: context.c.surface,
                borderRadius: BorderRadius.vertical(top: Radius.circular(28)),
              ),
              child: SingleChildScrollView(
                padding: const EdgeInsets.fromLTRB(Gap.xl, Gap.xl, Gap.xl, Gap.xl),
                child: Center(
                  child: ConstrainedBox(
                    constraints: const BoxConstraints(maxWidth: 420),
                    child: AutofillGroup(
                      child: Form(
                        key: _form,
                        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                          Text('Sign in', style: t.headlineSmall),
                          const SizedBox(height: Gap.xs),
                          Text('Use the driver account the admin created for you.', style: t.bodyMedium),
                          const SizedBox(height: Gap.xl),
                          TextFormField(
                            controller: _email,
                            keyboardType: TextInputType.emailAddress,
                            autofillHints: const [AutofillHints.email],
                            textInputAction: TextInputAction.next,
                            decoration: const InputDecoration(labelText: 'Email', prefixIcon: Icon(Icons.mail_outline)),
                            validator: (v) => (v == null || !v.contains('@')) ? 'Enter your email' : null,
                          ),
                          const SizedBox(height: Gap.lg),
                          PasswordField(
                            controller: _password,
                            label: 'Password',
                            autofill: const [AutofillHints.password],
                            onSubmitted: (_) => _submit(),
                          ),
                          Align(
                            alignment: Alignment.centerRight,
                            child: TextButton(onPressed: _busy ? null : _openForgot, child: const Text('Forgot password?')),
                          ),
                          AnimatedSize(
                            duration: const Duration(milliseconds: 220),
                            curve: Curves.easeOutCubic,
                            child: _error == null
                                ? const SizedBox(width: double.infinity)
                                : Padding(
                                    padding: const EdgeInsets.only(bottom: Gap.lg),
                                    child: ErrorBanner(_error!, title: _errorTitle),
                                  ),
                          ),
                          BusyButton(label: 'Sign in', busy: _busy, onPressed: _submit),
                          const SizedBox(height: Gap.lg),
                          TextButton(
                            onPressed: _busy ? null : _openRegister,
                            child: const Text('New driver? Create an account'),
                          ),
                          Text('Server: ${Api.instance.baseUrl}', textAlign: TextAlign.center, style: t.bodySmall),
                        ]),
                      ),
                    ),
                  ),
                ),
              ),
            ),
          ),
        ),
      ]),
    );
  }
}

/// Change the backend address without rebuilding the app (e.g. a phone on the same Wi-Fi as the PC).
class _ServerSheet extends StatefulWidget {
  const _ServerSheet();

  @override
  State<_ServerSheet> createState() => _ServerSheetState();
}

class _ServerSheetState extends State<_ServerSheet> {
  late final _url = TextEditingController(text: Api.instance.baseUrl);
  final _form = GlobalKey<FormState>();

  Future<void> _save([String? value]) async {
    if (value == null && !_form.currentState!.validate()) return;
    await Api.instance.setBaseUrl(value ?? _url.text);
    if (mounted) Navigator.pop(context);
  }

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: EdgeInsets.fromLTRB(Gap.xl, 0, Gap.xl, MediaQuery.viewInsetsOf(context).bottom + Gap.xl),
      child: Form(
        key: _form,
        child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Text('Server address', style: Theme.of(context).textTheme.titleMedium),
          const SizedBox(height: Gap.xs),
          Text('The online server is $onlineApiUrl. A server on a PC works only on the same Wi-Fi: use the PC\'s '
              'Wi-Fi IP, for example http://192.168.1.10:8000 (the Android emulator reaches the PC at '
              'http://10.0.2.2:8000).', style: Theme.of(context).textTheme.bodySmall),
          const SizedBox(height: Gap.lg),
          TextFormField(
            controller: _url,
            keyboardType: TextInputType.url,
            decoration: const InputDecoration(labelText: 'API base URL'),
            validator: (v) {
              final u = Uri.tryParse(v?.trim() ?? '');
              return (u == null || !u.hasScheme || u.host.isEmpty) ? 'Enter a full URL, like http://10.0.2.2:8000' : null;
            },
          ),
          const SizedBox(height: Gap.lg),
          FilledButton(onPressed: _save, child: const Text('Save')),
          const SizedBox(height: Gap.sm),
          OutlinedButton(onPressed: () => _save(''), child: Text('Use default ($defaultApiUrl)')),
        ]),
      ),
    );
  }
}
