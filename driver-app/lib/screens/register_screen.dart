import 'package:material_ui/material_ui.dart';

import '../api.dart';
import '../theme.dart';
import '../widgets.dart';

/// New driver sign-up. The account stays "pending" until the admin approves it in the dashboard (Accounts page).
class RegisterScreen extends StatefulWidget {
  const RegisterScreen({super.key});

  @override
  State<RegisterScreen> createState() => _RegisterScreenState();
}

class _RegisterScreenState extends State<RegisterScreen> {
  final _form = GlobalKey<FormState>();
  final _name = TextEditingController();
  final _email = TextEditingController();
  final _phone = TextEditingController();
  final _license = TextEditingController();
  final _password = TextEditingController();
  final _confirm = TextEditingController();
  bool _busy = false;
  String? _error;

  /// Same rules as the backend: 8+ characters, upper and lower case letter, digit.
  String? _checkPassword(String? v) {
    if (v == null || v.length < 8) return 'At least 8 characters';
    if (!RegExp(r'[A-Z]').hasMatch(v)) return 'Add an uppercase letter';
    if (!RegExp(r'[a-z]').hasMatch(v)) return 'Add a lowercase letter';
    if (!RegExp(r'\d').hasMatch(v)) return 'Add a digit';
    return null;
  }

  Future<void> _submit() async {
    if (!_form.currentState!.validate()) return;
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final res = await Api.instance.post('/auth/register-driver', {
        'name': _name.text.trim(),
        'email': _email.text.trim(),
        'password': _password.text,
        if (_phone.text.trim().isNotEmpty) 'phone': _phone.text.trim(),
        if (_license.text.trim().isNotEmpty) 'license_no': _license.text.trim(),
      }) as Map<String, dynamic>;
      if (!mounted) return;
      await showDialog<void>(
        context: context,
        builder: (c) => AlertDialog(
          icon: const Icon(Icons.hourglass_top, color: brandGreen, size: 40),
          title: const Text('Registration sent'),
          content: Text(res['message'] as String),
          actions: [FilledButton(onPressed: () => Navigator.pop(c), child: const Text('Back to login'))],
        ),
      );
      if (mounted) Navigator.pop(context, _email.text.trim());
    } on ApiException catch (e) {
      setState(() => _error = e.message);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    InputDecoration deco(String label, IconData icon) => InputDecoration(labelText: label, prefixIcon: Icon(icon));
    return Scaffold(
      appBar: AppBar(title: const Text('Create driver account')),
      body: Center(
        child: SingleChildScrollView(
          padding: const EdgeInsets.all(20),
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 480),
            child: Form(
              key: _form,
              child: Column(children: [
                Text('Fill in your details. The admin checks them and approves your account before you can log in.',
                    style: TextStyle(color: context.c.body)),
                const SizedBox(height: 16),
                TextFormField(
                  controller: _name,
                  decoration: deco('Full name', Icons.person_outline),
                  validator: (v) => (v == null || v.trim().length < 2) ? 'Enter your name' : null,
                ),
                TextFormField(
                  controller: _email,
                  keyboardType: TextInputType.emailAddress,
                  decoration: deco('Email', Icons.email_outlined),
                  validator: (v) => (v == null || !RegExp(r'^\S+@\S+\.\S+$').hasMatch(v.trim())) ? 'Enter a valid email' : null,
                ),
                TextFormField(
                  controller: _phone,
                  keyboardType: TextInputType.phone,
                  decoration: deco('Phone (optional)', Icons.phone_outlined),
                ),
                TextFormField(
                  controller: _license,
                  decoration: deco('Driving licence no. (optional)', Icons.badge_outlined),
                ),
                TextFormField(
                  controller: _password,
                  obscureText: true,
                  decoration: deco('Password', Icons.lock_outline),
                  validator: _checkPassword,
                ),
                TextFormField(
                  controller: _confirm,
                  obscureText: true,
                  decoration: deco('Confirm password', Icons.lock_outline),
                  validator: (v) => v != _password.text ? 'Passwords do not match' : null,
                  onFieldSubmitted: (_) => _submit(),
                ),
                if (_error != null) ...[
                  const SizedBox(height: 12),
                  Text(_error!, style: TextStyle(color: AppColors.danger)),
                ],
                const SizedBox(height: 20),
                SizedBox(
                  width: double.infinity,
                  child: FilledButton(
                    onPressed: _busy ? null : _submit,
                    child: _busy
                        ? const SizedBox(height: 20, width: 20, child: CircularProgressIndicator(strokeWidth: 2))
                        : const Text('Register'),
                  ),
                ),
              ]),
            ),
          ),
        ),
      ),
    );
  }
}
