import 'package:material_ui/material_ui.dart';

import 'drive_screen.dart';
import 'emergency_screen.dart';
import 'profile_screen.dart';
import 'tasks_screen.dart';

/// Bottom navigation. Drive (full-screen route map with the next bin) comes first, like a ride-hailing driver app.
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
      DriveScreen(onOpenTasks: () => setState(() => _tab = 1)),
      const TasksScreen(),
      const EmergencyScreen(),
      ProfileScreen(onLogout: widget.onLogout),
    ];
    const titles = ['Drive', 'My tasks', 'Report emergency', 'Profile'];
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
            icon: Icon(Icons.navigation_outlined),
            selectedIcon: Icon(Icons.navigation),
            label: 'Drive',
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
