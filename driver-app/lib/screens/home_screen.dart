import 'package:material_ui/material_ui.dart';

import 'emergency_screen.dart';
import 'profile_screen.dart';
import 'route_screen.dart';
import 'tasks_screen.dart';

/// Bottom navigation. Home (profile + on-duty switch) is the Sprint 1 screen; the others come from later sprints.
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
      ProfileScreen(onLogout: widget.onLogout),
      const TasksScreen(),
      const RouteScreen(),
      const EmergencyScreen(),
    ];
    const titles = ['Home', 'My tasks', 'My route', 'Report emergency'];
    return Scaffold(
      appBar: AppBar(title: Text(titles[_tab])),
      body: pages[_tab],
      bottomNavigationBar: NavigationBar(
        selectedIndex: _tab,
        onDestinationSelected: (i) => setState(() => _tab = i),
        destinations: const [
          NavigationDestination(icon: Icon(Icons.home_outlined), selectedIcon: Icon(Icons.home), label: 'Home'),
          NavigationDestination(icon: Icon(Icons.checklist_outlined), selectedIcon: Icon(Icons.checklist), label: 'Tasks'),
          NavigationDestination(icon: Icon(Icons.map_outlined), selectedIcon: Icon(Icons.map), label: 'Route'),
          NavigationDestination(icon: Icon(Icons.report_outlined), selectedIcon: Icon(Icons.report), label: 'Emergency'),
        ],
      ),
    );
  }
}
