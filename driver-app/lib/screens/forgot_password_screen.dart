import 'package:material_ui/material_ui.dart';

import '../api.dart';
import '../theme.dart';
import '../widgets.dart';

/// Step 1: ask for a reset token by email. Step 2: enter the token and a new password.
/// There is no email service in this project; when the backend runs with DEV_RETURN_RESET_TOKEN=true
/// it returns the token and the app fills it in.
class ForgotPasswordScreen extends StatefulWidget {
  const ForgotPasswordScreen({super.key, this.initialEmail = ''});
  final String initialEmail;

  @override
  State<ForgotPasswordScreen> createState() => _ForgotPasswordScreenState();
}

class _ForgotPasswordScreenState extends State<ForgotPasswordScreen> {
  final _form = GlobalKey<FormState>();
  late final _email = TextEditingController(text: widget.initialEmail);
  final _token = TextEditingController();
  final _password = TextEditingController();
  final _confirm = TextEditingController();
  bool _tokenStep = false;
  bool _busy = false;
  String? _notice;
  String? _error;

  Future<void> _run(Future<void> Function() job) async {
    if (!_form.currentState!.validate()) return;
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await job();
    } on ApiException catch (e) {
      setState(() => _error = e.message);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  void _requestToken() => _run(() async {
        final r = await Api.instance.forgotPassword(_email.text.trim());
        setState(() {
          _tokenStep = true;
          _notice = r.token != null ? '${r.message}. Development mode: the token was filled in for you.' : r.message;
          if (r.token != null) _token.text = r.token!;
        });
      });

  void _reset() => _run(() async {
        await Api.instance.resetPassword(_token.text.trim(), _password.text);
        if (mounted) Navigator.pop(context, true);
      });

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    return Scaffold(
      backgroundColor: AppColors.surface,
      appBar: AppBar(title: Text(_tokenStep ? 'Set a new password' : 'Forgot password'), shape: const Border()),
      body: SafeArea(
        child: SingleChildScrollView(
          padding: const EdgeInsets.all(Gap.xl),
          child: Form(
            key: _form,
            child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              Text(
                _tokenStep
                    ? 'Enter the reset token and choose a new password. Tokens expire after 15 minutes.'
                    : 'Enter your account email. We will issue a reset token.',
                style: t.bodyMedium,
              ),
              if (_notice != null) ...[
                const SizedBox(height: Gap.lg),
                Container(
                  padding: const EdgeInsets.all(Gap.md),
                  decoration: BoxDecoration(
                    color: AppColors.brandTint,
                    border: Border.all(color: AppColors.brandLine),
                    borderRadius: BorderRadius.circular(8),
                  ),
                  child: Text(_notice!, style: const TextStyle(color: AppColors.brandDark)),
                ),
              ],
              const SizedBox(height: Gap.xl),
              TextFormField(
                controller: _email,
                enabled: !_tokenStep,
                keyboardType: TextInputType.emailAddress,
                decoration: const InputDecoration(labelText: 'Email'),
                validator: (v) => (v == null || !v.contains('@')) ? 'Enter your email' : null,
              ),
              if (_tokenStep) ...[
                const SizedBox(height: Gap.lg),
                TextFormField(
                  controller: _token,
                  decoration: const InputDecoration(labelText: 'Reset token'),
                  style: const TextStyle(fontFamily: 'monospace', fontSize: 13),
                  validator: (v) => (v == null || v.trim().isEmpty) ? 'Enter the reset token' : null,
                ),
                const SizedBox(height: Gap.lg),
                PasswordField(
                  controller: _password,
                  label: 'New password',
                  helper: 'At least 8 characters with upper case, lower case and a digit',
                  validator: passwordRule,
                ),
                const SizedBox(height: Gap.lg),
                PasswordField(
                  controller: _confirm,
                  label: 'Confirm new password',
                  validator: (v) => v != _password.text ? 'The passwords do not match' : null,
                  onSubmitted: (_) => _reset(),
                ),
              ],
              const SizedBox(height: Gap.xl),
              if (_error != null) ...[ErrorBanner(_error!), const SizedBox(height: Gap.lg)],
              BusyButton(
                label: _tokenStep ? 'Update password' : 'Send reset token',
                busy: _busy,
                onPressed: _tokenStep ? _reset : _requestToken,
              ),
              if (_tokenStep)
                TextButton(
                  onPressed: _busy ? null : () => setState(() {
                    _tokenStep = false;
                    _notice = null;
                  }),
                  child: const Text('Use a different email'),
                ),
            ]),
          ),
        ),
      ),
    );
  }
}
