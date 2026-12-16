import 'package:material_ui/material_ui.dart';

import 'api.dart';
import 'screens/home_screen.dart';
import 'screens/login_screen.dart';
import 'theme.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  await Api.instance.loadToken();
  await ThemeController.instance.load();
  runApp(const DriverApp());
}

class DriverApp extends StatefulWidget {
  const DriverApp({super.key});

  @override
  State<DriverApp> createState() => _DriverAppState();
}

class _DriverAppState extends State<DriverApp> {
  bool _loggedIn = Api.instance.isLoggedIn;

  @override
  void initState() {
    super.initState();
    // token expired or account suspended -> back to the login screen
    Api.instance.onUnauthorized = () => setState(() => _loggedIn = false);
  }

  @override
  Widget build(BuildContext context) {
    return ValueListenableBuilder<ThemeMode>(
      valueListenable: ThemeController.instance,
      builder: (context, mode, _) => MaterialApp(
        title: 'Zero Touch Driver',
        debugShowCheckedModeBanner: false,
        theme: buildTheme(),
        darkTheme: buildTheme(dark: true),
        themeMode: mode,
        themeAnimationDuration: const Duration(milliseconds: 350),
        home: _loggedIn
            ? HomeScreen(
                onLogout: () async {
                  await Api.instance.logout();
                  setState(() => _loggedIn = false);
                },
              )
            : LoginScreen(onLoggedIn: () => setState(() => _loggedIn = true)),
      ),
    );
  }
}
