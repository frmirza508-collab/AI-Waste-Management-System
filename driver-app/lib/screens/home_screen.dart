import 'dart:async';

import 'package:geolocator/geolocator.dart';
import 'package:material_ui/material_ui.dart';

import '../api.dart';
import 'drive_screen.dart';
import 'emergency_screen.dart';
import 'profile_screen.dart';
import 'tasks_screen.dart';

/// Bottom navigation. Home (full-screen live map with the duty slider, or the next bin on a route) comes first.
class HomeScreen extends StatefulWidget {
  const HomeScreen({super.key, required this.onLogout});
  final Future<void> Function() onLogout;

  @override
  State<HomeScreen> createState() => _HomeScreenState();
}

class _HomeScreenState extends State<HomeScreen> {
  int _tab = 0;
  Timer? _locationTimer;
  bool _sending = false;

  @override
  void initState() {
    super.initState();
    // the admin's live map: while the driver is on duty, send the GPS position every 30 seconds
    _locationTimer = Timer.periodic(const Duration(seconds: 30), (_) => _reportLocation());
    Future.delayed(const Duration(seconds: 5), _reportLocation);
  }

  @override
  void dispose() {
    _locationTimer?.cancel();
    super.dispose();
  }

  Future<void> _reportLocation() async {
    if (_sending || !Api.instance.isLoggedIn) return;
    _sending = true;
    try {
      final me = await Api.instance.get('/drivers/me') as Map<String, dynamic>;
      if (me['availability'] == 'unavailable') return; // off duty: the location is not shared
      // only when the driver already allowed location (the Home map asks once); never prompt every 30 s
      final permission = await Geolocator.checkPermission();
      if (permission != LocationPermission.whileInUse && permission != LocationPermission.always) return;
      if (!await Geolocator.isLocationServiceEnabled()) return;
      final pos = await Geolocator.getCurrentPosition(
        locationSettings: const LocationSettings(accuracy: LocationAccuracy.high, timeLimit: Duration(seconds: 15)),
      );
      await Api.instance.put('/drivers/me/location', {'latitude': pos.latitude, 'longitude': pos.longitude});
    } catch (_) {
      // no signal or no server for a moment: the next tick tries again
    } finally {
      _sending = false;
    }
  }

  @override
  Widget build(BuildContext context) {
    final pages = [
      DriveScreen(onOpenTasks: () => setState(() => _tab = 1)),
      const TasksScreen(),
      const EmergencyScreen(),
      ProfileScreen(onLogout: widget.onLogout),
    ];
    const titles = ['Home', 'My tasks', 'Report emergency', 'Profile'];
    return Scaffold(
      appBar: _tab == 0
          ? null
          : AppBar(title: Text(titles[_tab])), // the map runs edge to edge
      body: pages[_tab],
      bottomNavigationBar: NavigationBar(
        selectedIndex: _tab,
        onDestinationSelected: (i) => setState(() => _tab = i),
        destinations: const [
          NavigationDestination(
            icon: Icon(Icons.home_outlined),
            selectedIcon: Icon(Icons.home_rounded),
            label: 'Home',
          ),
          NavigationDestination(
            icon: Icon(Icons.checklist_outlined),
            selectedIcon: Icon(Icons.checklist),
            label: 'Tasks',
          ),
          NavigationDestination(
            icon: Icon(Icons.report_outlined),
            selectedIcon: Icon(Icons.report),
            label: 'Emergency',
          ),
          NavigationDestination(
            icon: Icon(Icons.person_outline),
            selectedIcon: Icon(Icons.person),
            label: 'Profile',
          ),
        ],
      ),
    );
  }
}
