import 'package:material_ui/material_ui.dart';

import 'emergency_screen.dart';
import 'profile_screen.dart';
import 'route_screen.dart';
import 'tasks_screen.dart';

/// Bottom navigation with the four driver screens.
class HomeScreen extends StatefulWidget {
  const HomeScreen({super.key, required this.onLogout});
  final Future<void> Function() onLogout;

  @override
  State<HomeScreen> createState() => _HomeScreenState();
}

class _HomeScreenState extends State<HomeScreen> {
  int _tab = 0;

  @override
  Widget build(BuildContext context) {
    final pages = [
      const TasksScreen(),
      const RouteScreen(),
      const EmergencyScreen(),
      ProfileScreen(onLogout: widget.onLogout),
    ];
    const titles = ['My tasks', 'My route', 'Report emergency', 'Profile'];
    return Scaffold(
      appBar: AppBar(title: Text(titles[_tab])),
      body: pages[_tab],
      bottomNavigationBar: NavigationBar(
        selectedIndex: _tab,
        onDestinationSelected: (i) => setState(() => _tab = i),
        destinations: const [
          NavigationDestination(icon: Icon(Icons.checklist), label: 'Tasks'),
          NavigationDestination(icon: Icon(Icons.map_outlined), label: 'Route'),
          NavigationDestination(icon: Icon(Icons.warning_amber), label: 'Emergency'),
          NavigationDestination(icon: Icon(Icons.person_outline), label: 'Profile'),
        ],
      ),
    );
  }
}
