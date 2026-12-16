import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';

import 'package:driver_app/models.dart';
import 'package:driver_app/screens/login_screen.dart';
import 'package:driver_app/screens/change_password_screen.dart';
import 'package:driver_app/screens/forgot_password_screen.dart';
import 'package:driver_app/screens/register_screen.dart';
import 'package:driver_app/widgets.dart';

void main() {
  testWidgets('login screen shows the driver form and validates it', (tester) async {
    await tester.pumpWidget(MaterialApp(home: LoginScreen(onLoggedIn: () {})));
    expect(find.text('Sign in'), findsNWidgets(2)); // heading + button
    expect(find.text('Forgot password?'), findsOneWidget);
    await tester.tap(find.widgetWithText(FilledButton, 'Sign in'));
    await tester.pump();
    expect(find.text('Enter your email'), findsOneWidget);
    expect(find.text('Enter your password'), findsOneWidget);
    expect(find.text('New driver? Create an account'), findsOneWidget);
  });

  testWidgets('register screen checks the password rules', (tester) async {
    await tester.pumpWidget(const MaterialApp(home: RegisterScreen()));
    await tester.enterText(find.byType(TextFormField).at(4), 'weakpass');
    await tester.tap(find.text('Register'));
    await tester.pump();
    expect(find.text('Enter your name'), findsOneWidget);
    expect(find.text('Add an uppercase letter'), findsOneWidget);
  });

  testWidgets('forgot password screen validates the email first', (tester) async {
    await tester.pumpWidget(const MaterialApp(home: ForgotPasswordScreen()));
    expect(find.text('Send reset token'), findsOneWidget);
    await tester.tap(find.text('Send reset token'));
    await tester.pump();
    expect(find.text('Enter your email'), findsOneWidget);
  });

  testWidgets('change password screen applies the password rule', (tester) async {
    await tester.pumpWidget(const MaterialApp(home: ChangePasswordScreen()));
    await tester.enterText(find.byType(TextFormField).at(0), 'Old-pass1');
    await tester.enterText(find.byType(TextFormField).at(1), 'short');
    await tester.tap(find.widgetWithText(FilledButton, 'Change password'));
    await tester.pump();
    expect(find.text('Use at least 8 characters'), findsOneWidget);
  });

  test('password rule matches the backend', () {
    expect(passwordRule('abcdefgh'), 'Add an uppercase letter');
    expect(passwordRule('Abcdefgh'), 'Add a digit');
    expect(passwordRule('Abcdefg1'), isNull);
  });

  test('route JSON from the backend is parsed', () {
    final r = DriverRoute.fromJson({
      'total_distance_km': 20.46, 'distance_source': 'haversine', 'start_latitude': 31.5, 'start_longitude': 74.3,
      'duration_minutes': null, 'path': [], 'google_maps_url': 'https://www.google.com/maps/dir/?api=1',
      'created_at': '2026-12-04T10:00:00',
      'stops': [
        {'sequence': 1, 'task_id': 7, 'latitude': 31.51, 'longitude': 74.31, 'distance_from_prev_km': 1.5,
         'dustbin': {'id': 1, 'code': 'DB-0101', 'location': 'Mall Road', 'latitude': 31.51, 'longitude': 74.31, 'fill_percentage': 85}},
      ],
    });
    expect(r.stops.single.dustbin!.code, 'DB-0101');
    expect(r.createdAt!.isUtc, isFalse); // converted to local time
  });
}
