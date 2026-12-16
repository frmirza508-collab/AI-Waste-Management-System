import 'package:material_ui/material_ui.dart';
import 'package:shared_preferences/shared_preferences.dart';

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

/// Surface and text colours for the current brightness. Use `context.c.ink` instead of AppColors.ink on
/// anything that sits on a page surface, so night mode works.
class Palette {
  const Palette({required this.ink, required this.body, required this.muted, required this.line,
      required this.surface, required this.canvas, required this.tint, required this.dangerTint});
  final Color ink, body, muted, line, surface, canvas, tint, dangerTint;

  static const light = Palette(
    ink: AppColors.ink, body: AppColors.body, muted: AppColors.muted, line: AppColors.line,
    surface: AppColors.surface, canvas: AppColors.canvas, tint: AppColors.brandTint, dangerTint: AppColors.dangerTint);
  static const dark = Palette(
    ink: Color(0xFFF1F5F9), body: Color(0xFFC3CDDD), muted: Color(0xFF8D9BB5), line: Color(0xFF1F2C4D),
    surface: Color(0xFF0B1530), canvas: Color(0xFF060D1F), tint: Color(0xFF12224A), dangerTint: Color(0xFF3A1218));
}

extension PaletteOf on BuildContext {
  Palette get c => Theme.of(this).brightness == Brightness.dark ? Palette.dark : Palette.light;
  bool get isDark => Theme.of(this).brightness == Brightness.dark;
}

/// Light / night mode, saved on the phone. Starts with the phone's own setting.
class ThemeController extends ValueNotifier<ThemeMode> {
  ThemeController._() : super(ThemeMode.system);
  static final instance = ThemeController._();
  static const _key = 'theme_mode';

  Future<void> load() async {
    final saved = (await SharedPreferences.getInstance()).getString(_key);
    value = switch (saved) { 'dark' => ThemeMode.dark, 'light' => ThemeMode.light, _ => ThemeMode.system };
  }

  Future<void> set(ThemeMode mode) async {
    value = mode;
    await (await SharedPreferences.getInstance()).setString(_key, mode.name);
  }
}

ThemeData buildTheme({bool dark = false}) {
  final p = dark ? Palette.dark : Palette.light;
  final brand = dark ? const Color(0xFF60A5FA) : AppColors.brand; // lighter blue reads better on navy
  final scheme = ColorScheme.fromSeed(
    seedColor: AppColors.brand,
    brightness: dark ? Brightness.dark : Brightness.light,
    primary: brand,
    onPrimary: dark ? AppColors.night : Colors.white,
    surface: p.surface,
    onSurface: p.ink,
    error: dark ? const Color(0xFFFCA5A5) : AppColors.danger,
  );
  const radius = BorderRadius.all(Radius.circular(12));
  final base = ThemeData(useMaterial3: true, colorScheme: scheme, brightness: dark ? Brightness.dark : Brightness.light);
  final text = base.textTheme.apply(bodyColor: p.ink, displayColor: p.ink);
  final field = dark ? const Color(0xFF2C3B61) : const Color(0xFFCBD5E1);

  return base.copyWith(
    scaffoldBackgroundColor: p.canvas,
    textTheme: text.copyWith(
      headlineSmall: text.headlineSmall?.copyWith(fontSize: 26, fontWeight: FontWeight.w800, letterSpacing: -0.6),
      titleMedium: text.titleMedium?.copyWith(fontSize: 16, fontWeight: FontWeight.w600),
      bodyMedium: text.bodyMedium?.copyWith(fontSize: 14, color: p.body, height: 1.45),
      bodySmall: text.bodySmall?.copyWith(fontSize: 12.5, color: p.muted),
      labelLarge: text.labelLarge?.copyWith(fontSize: 15, fontWeight: FontWeight.w600),
    ),
    appBarTheme: AppBarTheme(
      backgroundColor: p.surface,
      foregroundColor: p.ink,
      elevation: 0,
      scrolledUnderElevation: 0,
      centerTitle: false,
      titleTextStyle: TextStyle(fontSize: 18, fontWeight: FontWeight.w700, color: p.ink),
      shape: Border(bottom: BorderSide(color: p.line)),
    ),
    cardTheme: CardThemeData(
      color: p.surface,
      elevation: 0,
      margin: EdgeInsets.zero,
      shape: RoundedRectangleBorder(borderRadius: radius, side: BorderSide(color: p.line)),
    ),
    dividerTheme: DividerThemeData(color: p.line, space: 1, thickness: 1),
    inputDecorationTheme: InputDecorationTheme(
      filled: true,
      fillColor: p.surface,
      contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 14),
      border: OutlineInputBorder(borderRadius: radius, borderSide: BorderSide(color: field)),
      enabledBorder: OutlineInputBorder(borderRadius: radius, borderSide: BorderSide(color: field)),
      focusedBorder: OutlineInputBorder(borderRadius: radius, borderSide: BorderSide(color: brand, width: 2)),
      errorBorder: OutlineInputBorder(borderRadius: radius, borderSide: BorderSide(color: scheme.error)),
      labelStyle: TextStyle(color: p.body),
      helperStyle: TextStyle(color: p.muted, fontSize: 12),
      helperMaxLines: 2,
    ),
    filledButtonTheme: FilledButtonThemeData(
      style: FilledButton.styleFrom(
        minimumSize: const Size.fromHeight(50), // 48dp+ touch target
        shape: const RoundedRectangleBorder(borderRadius: radius),
        textStyle: const TextStyle(fontSize: 15, fontWeight: FontWeight.w700),
      ),
    ),
    outlinedButtonTheme: OutlinedButtonThemeData(
      style: OutlinedButton.styleFrom(
        minimumSize: const Size.fromHeight(50),
        foregroundColor: p.ink,
        side: BorderSide(color: field),
        shape: const RoundedRectangleBorder(borderRadius: radius),
      ),
    ),
    textButtonTheme: TextButtonThemeData(
      style: TextButton.styleFrom(foregroundColor: brand, minimumSize: const Size(48, 44)),
    ),
    listTileTheme: ListTileThemeData(iconColor: p.muted, minVerticalPadding: 12),
    switchTheme: SwitchThemeData(
      thumbColor: WidgetStateProperty.resolveWith((s) => s.contains(WidgetState.selected) ? Colors.white : null),
      trackColor: WidgetStateProperty.resolveWith((s) => s.contains(WidgetState.selected) ? brand : null),
    ),
    navigationBarTheme: NavigationBarThemeData(
      backgroundColor: p.surface,
      indicatorColor: dark ? const Color(0x33FACC15) : AppColors.brandTint,
      elevation: 0,
      height: 68,
      iconTheme: WidgetStateProperty.resolveWith((s) => IconThemeData(
          color: s.contains(WidgetState.selected) ? (dark ? AppColors.sun : AppColors.brand) : p.muted)),
      labelTextStyle: WidgetStateProperty.resolveWith((s) => TextStyle(
          fontSize: 12,
          fontWeight: s.contains(WidgetState.selected) ? FontWeight.w700 : FontWeight.w500,
          color: s.contains(WidgetState.selected) ? p.ink : p.muted)),
    ),
    bottomSheetTheme: BottomSheetThemeData(backgroundColor: p.surface, surfaceTintColor: Colors.transparent),
    dialogTheme: DialogThemeData(backgroundColor: p.surface, surfaceTintColor: Colors.transparent),
    snackBarTheme: const SnackBarThemeData(behavior: SnackBarBehavior.floating),
  );
}
