import 'package:material_ui/material_ui.dart';

import '../api.dart';
import '../theme.dart';
import '../widgets.dart';

class ChangePasswordScreen extends StatefulWidget {
  const ChangePasswordScreen({super.key});

  @override
  State<ChangePasswordScreen> createState() => _ChangePasswordScreenState();
}

class _ChangePasswordScreenState extends State<ChangePasswordScreen> {
  final _form = GlobalKey<FormState>();
  final _current = TextEditingController();
  final _new = TextEditingController();
  final _confirm = TextEditingController();
  bool _busy = false;
  String? _error;

  Future<void> _save() async {
    if (!_form.currentState!.validate()) return;
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await Api.instance.changePassword(_current.text, _new.text);
      if (mounted) {
        showMessage(context, 'Password changed');
        Navigator.pop(context);
      }
    } on ApiException catch (e) {
      setState(() => _error = e.message);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Change password')),
      body: SafeArea(
        child: SingleChildScrollView(
          padding: const EdgeInsets.all(Gap.lg),
          child: Form(
            key: _form,
            child: Card(
              child: Padding(
                padding: const EdgeInsets.all(Gap.lg),
                child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                  PasswordField(controller: _current, label: 'Current password'),
                  const SizedBox(height: Gap.lg),
                  PasswordField(
                    controller: _new,
                    label: 'New password',
                    helper: 'At least 8 characters with upper case, lower case and a digit',
                    validator: passwordRule,
                  ),
                  const SizedBox(height: Gap.lg),
                  PasswordField(
                    controller: _confirm,
                    label: 'Confirm new password',
                    validator: (v) => v != _new.text ? 'The passwords do not match' : null,
                    onSubmitted: (_) => _save(),
                  ),
                  const SizedBox(height: Gap.xl),
                  if (_error != null) ...[ErrorBanner(_error!), const SizedBox(height: Gap.lg)],
                  BusyButton(label: 'Change password', busy: _busy, onPressed: _save),
                ]),
              ),
            ),
          ),
        ),
      ),
    );
  }
}
