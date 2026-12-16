import 'package:geolocator/geolocator.dart';
import 'package:material_ui/material_ui.dart';
import 'package:url_launcher/url_launcher.dart';

import 'theme.dart';

const brandGreen = AppColors.brand;

void showMessage(BuildContext context, String text, {bool error = false}) {
  ScaffoldMessenger.of(context).showSnackBar(SnackBar(
    content: Text(text),
    backgroundColor: error ? AppColors.danger : AppColors.ink,
  ));
}

/// Same rule as the backend: 8+ characters with upper case, lower case and a digit.
String? passwordRule(String? v) {
  if (v == null || v.length < 8) return 'Use at least 8 characters';
  if (!v.contains(RegExp(r'[A-Z]'))) return 'Add an uppercase letter';
  if (!v.contains(RegExp(r'[a-z]'))) return 'Add a lowercase letter';
  if (!v.contains(RegExp(r'[0-9]'))) return 'Add a digit';
  return null;
}

/// Inline error box under a form (role: alert for screen readers).
class ErrorBanner extends StatelessWidget {
  const ErrorBanner(this.message, {super.key, this.title});
  final String message;
  final String? title;

  @override
  Widget build(BuildContext context) {
    return Semantics(
      liveRegion: true,
      child: Container(
        width: double.infinity,
        padding: const EdgeInsets.all(Gap.md),
        decoration: BoxDecoration(
          color: AppColors.dangerTint,
          border: Border.all(color: const Color(0xFFFECACA)),
          borderRadius: BorderRadius.circular(8),
        ),
        child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
          const Icon(Icons.error_outline, size: 20, color: AppColors.danger),
          const SizedBox(width: Gap.sm),
          Expanded(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              if (title != null)
                Text(title!, style: const TextStyle(fontWeight: FontWeight.w600, color: AppColors.danger)),
              Text(message, style: const TextStyle(color: Color(0xFF7F1D1D))),
            ]),
          ),
        ]),
      ),
    );
  }
}

/// Password field with a show/hide button.
class PasswordField extends StatefulWidget {
  const PasswordField({super.key, required this.controller, required this.label, this.helper, this.validator,
      this.onSubmitted, this.autofill});
  final TextEditingController controller;
  final String label;
  final String? helper;
  final String? Function(String?)? validator;
  final void Function(String)? onSubmitted;
  final Iterable<String>? autofill;

  @override
  State<PasswordField> createState() => _PasswordFieldState();
}

class _PasswordFieldState extends State<PasswordField> {
  bool _hide = true;

  @override
  Widget build(BuildContext context) {
    return TextFormField(
      controller: widget.controller,
      obscureText: _hide,
      autofillHints: widget.autofill,
      decoration: InputDecoration(
        labelText: widget.label,
        helperText: widget.helper,
        prefixIcon: const Icon(Icons.lock_outline),
        suffixIcon: IconButton(
          tooltip: _hide ? 'Show password' : 'Hide password',
          icon: Icon(_hide ? Icons.visibility_outlined : Icons.visibility_off_outlined),
          onPressed: () => setState(() => _hide = !_hide),
        ),
      ),
      validator: widget.validator ?? (v) => (v == null || v.isEmpty) ? 'Enter your password' : null,
      onFieldSubmitted: widget.onSubmitted,
    );
  }
}

/// Full-width primary button that shows a spinner while busy.
class BusyButton extends StatelessWidget {
  const BusyButton({super.key, required this.label, required this.busy, required this.onPressed});
  final String label;
  final bool busy;
  final VoidCallback onPressed;

  @override
  Widget build(BuildContext context) {
    return FilledButton(
      onPressed: busy ? null : onPressed,
      child: busy
          ? const SizedBox(height: 20, width: 20, child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white))
          : Text(label),
    );
  }
}

/// App mark used on the sign-in screens.
class BrandMark extends StatelessWidget {
  const BrandMark({super.key, this.onDark = false});
  final bool onDark;

  @override
  Widget build(BuildContext context) {
    return Row(children: [
      Container(
        width: 38,
        height: 38,
        decoration: BoxDecoration(color: onDark ? AppColors.sun : AppColors.brand, borderRadius: BorderRadius.circular(10)),
        child: Icon(Icons.delete_outline, color: onDark ? AppColors.night : Colors.white, size: 21),
      ),
      const SizedBox(width: Gap.md),
      Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Text('Zero Touch',
            style: TextStyle(fontWeight: FontWeight.w800, fontSize: 16, color: onDark ? Colors.white : AppColors.ink)),
        Text('Driver app', style: TextStyle(fontSize: 12, color: onDark ? const Color(0xB3BFDBFE) : AppColors.muted)),
      ]),
    ]);
  }
}

/// Small card section with an optional heading.
class Section extends StatelessWidget {
  const Section({super.key, this.title, required this.children});
  final String? title;
  final List<Widget> children;

  @override
  Widget build(BuildContext context) {
    return Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      if (title != null)
        Padding(
          padding: const EdgeInsets.fromLTRB(Gap.xs, Gap.xl, Gap.xs, Gap.sm),
          child: Text(title!.toUpperCase(),
              style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600, letterSpacing: 0.6, color: AppColors.muted)),
        ),
      Card(child: Column(children: [
        for (var i = 0; i < children.length; i++) ...[
          if (i > 0) const Divider(indent: Gap.lg),
          children[i],
        ],
      ])),
    ]);
  }
}

/// Small coloured label, e.g. for task status or priority.
class Pill extends StatelessWidget {
  const Pill(this.text, {super.key, this.color = Colors.blueGrey});
  final String text;
  final Color color;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
      decoration: BoxDecoration(color: color.withValues(alpha: 0.12), borderRadius: BorderRadius.circular(20)),
      child: Text(text, style: TextStyle(color: color, fontSize: 12, fontWeight: FontWeight.w600)),
    );
  }
}

Color statusColor(String status) => switch (status) {
      'available' || 'completed' || 'resolved' || 'active' => AppColors.brand,
      'assigned' || 'in_progress' => const Color(0xFF0369A1),
      'busy' || 'pending' => AppColors.warning,
      'cancelled' || 'reported' || 'suspended' => AppColors.danger,
      _ => AppColors.muted, // unavailable and anything else
    };

Color priorityColor(String p) => switch (p) {
      'high' => AppColors.danger,
      'medium' => AppColors.warning,
      _ => AppColors.brand,
    };

/// Shown when a request fails, with a retry button.
class ErrorView extends StatelessWidget {
  const ErrorView(this.message, {super.key, required this.onRetry});
  final String message;
  final VoidCallback onRetry;

  @override
  Widget build(BuildContext context) {
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(24),
        child: Column(mainAxisSize: MainAxisSize.min, children: [
          const Icon(Icons.cloud_off_outlined, color: AppColors.muted, size: 40),
          const SizedBox(height: 12),
          Text(message, textAlign: TextAlign.center),
          const SizedBox(height: 12),
          OutlinedButton.icon(onPressed: onRetry, icon: const Icon(Icons.refresh), label: const Text('Retry')),
        ]),
      ),
    );
  }
}

class EmptyView extends StatelessWidget {
  const EmptyView(this.icon, this.text, {super.key});
  final IconData icon;
  final String text;

  @override
  Widget build(BuildContext context) {
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(24),
        child: Column(mainAxisSize: MainAxisSize.min, children: [
          Icon(icon, color: AppColors.muted, size: 40),
          const SizedBox(height: 12),
          Text(text, textAlign: TextAlign.center, style: const TextStyle(color: AppColors.body)),
        ]),
      ),
    );
  }
}

/// Opens Google Maps (app on the phone, website on the web) - no API key needed.
Future<void> openGoogleMaps(BuildContext context, String url) async {
  final ok = await launchUrl(Uri.parse(url), mode: LaunchMode.externalApplication);
  if (!ok && context.mounted) showMessage(context, 'Could not open Google Maps', error: true);
}

String navigateToUrl(double lat, double lng) =>
    'https://www.google.com/maps/dir/?api=1&destination=$lat,$lng&travelmode=driving';

/// Current GPS position, or throws a readable message.
Future<Position> currentPosition() async {
  if (!await Geolocator.isLocationServiceEnabled()) {
    throw Exception('Location is turned off on this device');
  }
  var permission = await Geolocator.checkPermission();
  if (permission == LocationPermission.denied) permission = await Geolocator.requestPermission();
  if (permission == LocationPermission.denied || permission == LocationPermission.deniedForever) {
    throw Exception('Location permission was not given');
  }
  return Geolocator.getCurrentPosition(
    locationSettings: const LocationSettings(accuracy: LocationAccuracy.high, timeLimit: Duration(seconds: 15)),
  );
}
