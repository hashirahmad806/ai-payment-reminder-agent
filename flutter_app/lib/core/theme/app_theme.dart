import 'package:material_ui/material_ui.dart';
import 'package:google_fonts/google_fonts.dart';

import 'app_tokens.dart';

/// Builds Material 3 ThemeData locked to Emerald Ledger + Poppins typography.
class AppTheme {
  AppTheme._();

  /// Disable runtime font HTTP fetching inside headless widget tests.
  static bool allowRuntimeFontFetch = true;

  static TextTheme _buildTextTheme({required bool allowGoogleFonts}) {
    final base = ThemeData(useMaterial3: true).textTheme.apply(
          bodyColor: AppTokens.ink,
          displayColor: AppTokens.ink,
        );
    if (!allowGoogleFonts || !allowRuntimeFontFetch) {
      return base;
    }
    final poppinsFamily = GoogleFonts.poppins().fontFamily;
    return base.apply(
      fontFamily: poppinsFamily,
      bodyColor: AppTokens.ink,
      displayColor: AppTokens.ink,
    );
  }

  static TextStyle monoStyle({
    double fontSize = 12,
    FontWeight fontWeight = FontWeight.w500,
    Color? color,
  }) {
    final baseStyle = TextStyle(
      fontFamily: 'monospace',
      fontSize: fontSize,
      fontWeight: fontWeight,
      color: color ?? AppTokens.ink,
      fontFeatures: const [FontFeature.tabularFigures()],
    );
    if (!allowRuntimeFontFetch) {
      return baseStyle;
    }
    return GoogleFonts.jetBrainsMono(
      textStyle: baseStyle,
      fontSize: fontSize,
      fontWeight: fontWeight,
      color: color ?? AppTokens.ink,
    );
  }

  static ThemeData light({bool allowGoogleFonts = true}) {
    final textTheme = _buildTextTheme(allowGoogleFonts: allowGoogleFonts);
    const colorScheme = ColorScheme.light(
      primary: AppTokens.primary,
      onPrimary: AppTokens.onPrimary,
      secondary: AppTokens.ink,
      onSecondary: Colors.white,
      error: AppTokens.danger,
      onError: Colors.white,
      surface: AppTokens.surface,
      onSurface: AppTokens.ink,
      outline: AppTokens.border,
      outlineVariant: AppTokens.borderStrong,
    );

    return ThemeData(
      useMaterial3: true,
      colorScheme: colorScheme,
      scaffoldBackgroundColor: AppTokens.canvas,
      textTheme: textTheme,
      appBarTheme: const AppBarTheme(
        backgroundColor: AppTokens.surface,
        foregroundColor: AppTokens.ink,
        elevation: 0,
        scrolledUnderElevation: 0,
        surfaceTintColor: Colors.transparent,
      ),
      dividerTheme: const DividerThemeData(
        color: AppTokens.border,
        thickness: 1,
        space: 1,
      ),
      inputDecorationTheme: InputDecorationTheme(
        filled: true,
        fillColor: AppTokens.surface,
        contentPadding: const EdgeInsets.symmetric(
          horizontal: 14,
          vertical: 14,
        ),
        hintStyle: const TextStyle(color: AppTokens.inkSubtle, fontSize: 13),
        border: OutlineInputBorder(
          borderRadius: BorderRadius.circular(AppTokens.radiusMd),
          borderSide: const BorderSide(color: AppTokens.border),
        ),
        enabledBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(AppTokens.radiusMd),
          borderSide: const BorderSide(color: AppTokens.border),
        ),
        focusedBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(AppTokens.radiusMd),
          borderSide: const BorderSide(color: AppTokens.primary, width: 1.5),
        ),
        errorBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(AppTokens.radiusMd),
          borderSide: const BorderSide(color: AppTokens.danger),
        ),
      ),
      navigationBarTheme: NavigationBarThemeData(
        backgroundColor: AppTokens.surface,
        indicatorColor: AppTokens.primarySoft,
        elevation: 0,
        height: 68,
        labelTextStyle: WidgetStateProperty.resolveWith((states) {
          final active = states.contains(WidgetState.selected);
          return TextStyle(
            fontSize: 11,
            fontWeight: active ? FontWeight.w700 : FontWeight.w500,
            color: active ? AppTokens.primary : AppTokens.inkMuted,
          );
        }),
        iconTheme: WidgetStateProperty.resolveWith((states) {
          final active = states.contains(WidgetState.selected);
          return IconThemeData(
            size: 22,
            color: active ? AppTokens.primary : AppTokens.inkMuted,
          );
        }),
      ),
      bottomSheetTheme: const BottomSheetThemeData(
        backgroundColor: AppTokens.surface,
        surfaceTintColor: Colors.transparent,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.vertical(
            top: Radius.circular(AppTokens.radiusSheet),
          ),
        ),
      ),
    );
  }
}
