import 'package:material_ui/material_ui.dart';

/// Emerald Ledger color palette, spacing, and corner radii matching docs/design.md.
class AppTokens {
  AppTokens._();

  // Core Surfaces & Ink
  static const Color canvas = Color(0xFFF7F8FA);
  static const Color surface = Color(0xFFFFFFFF);
  static const Color surfaceSubtle = Color(0xFFF3F4F6);
  static const Color border = Color(0xFFE5E7EB);
  static const Color borderStrong = Color(0xFFD1D5DB);

  static const Color ink = Color(0xFF0F172A);
  static const Color inkSecondary = Color(0xFF334155);
  static const Color inkMuted = Color(0xFF64748B);
  static const Color inkSubtle = Color(0xFF94A3B8);

  // Brand Primary Accent (Emerald Trust)
  static const Color primary = Color(0xFF059669);
  static const Color primaryPressed = Color(0xFF047857);
  static const Color primarySoft = Color(0xFFECFDF5);
  static const Color primaryBorder = Color(0xFFA7F3D0);
  static const Color primaryInk = Color(0xFF065F46);
  static const Color onPrimary = Color(0xFFFFFFFF);

  // Semantic Status Colors
  static const Color danger = Color(0xFFDC2626);
  static const Color dangerSoft = Color(0xFFFEF2F2);
  static const Color dangerBorder = Color(0xFFFECACA);
  static const Color dangerInk = Color(0xFF991B1B);

  static const Color warning = Color(0xFFD97706);
  static const Color warningSoft = Color(0xFFFFFBEB);
  static const Color warningBorder = Color(0xFFFDE68A);
  static const Color warningInk = Color(0xFF92400E);

  static const Color info = Color(0xFF0284C7);
  static const Color infoSoft = Color(0xFFF0F9FF);
  static const Color infoBorder = Color(0xFFBAE6FD);
  static const Color infoInk = Color(0xFF075985);

  // 8dp Spacing Scale
  static const double space4 = 4;
  static const double space8 = 8;
  static const double space12 = 12;
  static const double space16 = 16;
  static const double space24 = 24;

  // Radii
  static const double radiusSm = 8;
  static const double radiusMd = 10;
  static const double radiusCard = 14;
  static const double radiusSheet = 20;
  static const double radiusPill = 999;

  // Unified Control Sizes
  static const double buttonHeight = 48;
  static const double compactButtonHeight = 40;
  static const double inputHeight = 48;
}
