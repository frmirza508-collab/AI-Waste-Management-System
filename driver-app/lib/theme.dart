import 'package:material_ui/material_ui.dart';

/// Same palette as the admin dashboard: electric blue on deep navy, sunshine yellow for the one
/// primary action on dark surfaces. Status colours (sky, amber, red) are used only for fill status.
class AppColors {
  static const brand = Color(0xFF1D4ED8); // blue 700, 6.7:1 on white
  static const brandDark = Color(0xFF1E40AF);
  static const brandTint = Color(0xFFEFF6FF);
  static const brandLine = Color(0xFFBFDBFE);
  static const night = Color(0xFF0A1530); // hero surfaces
  static const night2 = Color(0xFF16295A);
  static const sun = Color(0xFFFACC15); // main action on dark
  static const sunSoft = Color(0xFFFEF08A);
  static const ink = Color(0xFF0F172A); // slate 900
  static const body = Color(0xFF334155); // slate 700
  static const muted = Color(0xFF64748B); // slate 500
  static const line = Color(0xFFE2E8F0); // slate 200
  static const canvas = Color(0xFFF5F7FB);
  static const surface = Colors.white;
  static const danger = Color(0xFFB91C1C);
  static const dangerTint = Color(0xFFFEF2F2);
  static const warning = Color(0xFFB45309);
  static const warningTint = Color(0xFFFFFBEB);
}

/// 4-point spacing scale.
class Gap {
  static const xs = 4.0, sm = 8.0, md = 12.0, lg = 16.0, xl = 24.0, xxl = 32.0;
}

ThemeData buildTheme() {
  final scheme = ColorScheme.fromSeed(
    seedColor: AppColors.brand,
    primary: AppColors.brand,
    onPrimary: Colors.white,
    surface: AppColors.surface,
    onSurface: AppColors.ink,
    error: AppColors.danger,
  );
  const radius = BorderRadius.all(Radius.circular(12));
  final base = ThemeData(useMaterial3: true, colorScheme: scheme);
  final text = base.textTheme.apply(bodyColor: AppColors.ink, displayColor: AppColors.ink);

  return base.copyWith(
    scaffoldBackgroundColor: AppColors.canvas,
    textTheme: text.copyWith(
      headlineSmall: text.headlineSmall?.copyWith(fontSize: 26, fontWeight: FontWeight.w800, letterSpacing: -0.6),
      titleMedium: text.titleMedium?.copyWith(fontSize: 16, fontWeight: FontWeight.w600),
      bodyMedium: text.bodyMedium?.copyWith(fontSize: 14, color: AppColors.body, height: 1.45),
      bodySmall: text.bodySmall?.copyWith(fontSize: 12.5, color: AppColors.muted),
      labelLarge: text.labelLarge?.copyWith(fontSize: 15, fontWeight: FontWeight.w600),
    ),
    appBarTheme: const AppBarTheme(
      backgroundColor: AppColors.surface,
      foregroundColor: AppColors.ink,
      elevation: 0,
      scrolledUnderElevation: 0,
      centerTitle: false,
      titleTextStyle: TextStyle(fontSize: 18, fontWeight: FontWeight.w600, color: AppColors.ink),
      shape: Border(bottom: BorderSide(color: AppColors.line)),
    ),
    cardTheme: const CardThemeData(
      color: AppColors.surface,
      elevation: 0,
      margin: EdgeInsets.zero,
      shape: RoundedRectangleBorder(borderRadius: radius, side: BorderSide(color: AppColors.line)),
    ),
    dividerTheme: const DividerThemeData(color: AppColors.line, space: 1, thickness: 1),
    inputDecorationTheme: InputDecorationTheme(
      filled: true,
      fillColor: AppColors.surface,
      contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 14),
      border: const OutlineInputBorder(borderRadius: radius, borderSide: BorderSide(color: Color(0xFFCBD5E1))),
      enabledBorder: const OutlineInputBorder(borderRadius: radius, borderSide: BorderSide(color: Color(0xFFCBD5E1))),
      focusedBorder: const OutlineInputBorder(borderRadius: radius, borderSide: BorderSide(color: AppColors.brand, width: 2)),
      errorBorder: const OutlineInputBorder(borderRadius: radius, borderSide: BorderSide(color: AppColors.danger)),
      labelStyle: const TextStyle(color: AppColors.body),
      helperStyle: const TextStyle(color: AppColors.muted, fontSize: 12),
      helperMaxLines: 2,
    ),
    filledButtonTheme: FilledButtonThemeData(
      style: FilledButton.styleFrom(
        minimumSize: const Size.fromHeight(48), // 48dp touch target
        shape: const RoundedRectangleBorder(borderRadius: radius),
        textStyle: const TextStyle(fontSize: 15, fontWeight: FontWeight.w600),
      ),
    ),
    outlinedButtonTheme: OutlinedButtonThemeData(
      style: OutlinedButton.styleFrom(
        minimumSize: const Size.fromHeight(48),
        foregroundColor: AppColors.ink,
        side: const BorderSide(color: Color(0xFFCBD5E1)),
        shape: const RoundedRectangleBorder(borderRadius: radius),
      ),
    ),
    textButtonTheme: TextButtonThemeData(
      style: TextButton.styleFrom(foregroundColor: AppColors.brand, minimumSize: const Size(48, 44)),
    ),
    listTileTheme: const ListTileThemeData(iconColor: AppColors.muted, minVerticalPadding: 12),
    switchTheme: SwitchThemeData(
      thumbColor: WidgetStateProperty.resolveWith((s) => s.contains(WidgetState.selected) ? Colors.white : null),
      trackColor: WidgetStateProperty.resolveWith((s) => s.contains(WidgetState.selected) ? AppColors.brand : null),
    ),
    navigationBarTheme: NavigationBarThemeData(
      backgroundColor: AppColors.surface,
      indicatorColor: AppColors.brandTint,
      elevation: 0,
      height: 68,
      iconTheme: WidgetStateProperty.resolveWith((s) =>
          IconThemeData(color: s.contains(WidgetState.selected) ? AppColors.brand : AppColors.muted)),
      labelTextStyle: WidgetStateProperty.resolveWith((s) => TextStyle(
          fontSize: 12,
          fontWeight: s.contains(WidgetState.selected) ? FontWeight.w600 : FontWeight.w500,
          color: s.contains(WidgetState.selected) ? AppColors.ink : AppColors.muted)),
    ),
    snackBarTheme: const SnackBarThemeData(behavior: SnackBarBehavior.floating),
  );
}
