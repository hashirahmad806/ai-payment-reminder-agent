import 'package:material_ui/material_ui.dart';

import '../../core/theme/app_tokens.dart';

enum AppButtonVariant { primary, secondary, dangerSoft }

/// Unified 48dp / 40dp button matching Emerald Ledger design rules.
class PayPulseButton extends StatelessWidget {
  const PayPulseButton({
    super.key,
    required this.label,
    required this.onPressed,
    this.variant = AppButtonVariant.primary,
    this.icon,
    this.loading = false,
    this.compact = false,
    this.fullWidth = true,
  });

  final String label;
  final VoidCallback? onPressed;
  final AppButtonVariant variant;
  final IconData? icon;
  final bool loading;
  final bool compact;
  final bool fullWidth;

  @override
  Widget build(BuildContext context) {
    final effectiveOnPressed = loading ? null : onPressed;
    final height = compact ? AppTokens.compactButtonHeight : AppTokens.buttonHeight;

    final Color bg;
    final Color fg;
    final Color borderColor;
    switch (variant) {
      case AppButtonVariant.primary:
        bg = AppTokens.primary;
        fg = AppTokens.onPrimary;
        borderColor = AppTokens.primary;
      case AppButtonVariant.secondary:
        bg = AppTokens.surface;
        fg = AppTokens.ink;
        borderColor = AppTokens.borderStrong;
      case AppButtonVariant.dangerSoft:
        bg = AppTokens.dangerSoft;
        fg = AppTokens.dangerInk;
        borderColor = AppTokens.dangerBorder;
    }

    final child = loading
        ? SizedBox(
            width: 16,
            height: 16,
            child: CircularProgressIndicator(
              strokeWidth: 2,
              valueColor: AlwaysStoppedAnimation<Color>(fg),
            ),
          )
        : Row(
            mainAxisSize: fullWidth ? MainAxisSize.max : MainAxisSize.min,
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              if (icon != null) ...[
                Icon(icon, size: compact ? 16 : 18, color: fg),
                const SizedBox(width: 8),
              ],
              Flexible(
                child: Text(
                  label,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: TextStyle(
                    fontSize: compact ? 12 : 14,
                    fontWeight: FontWeight.w600,
                    color: fg,
                  ),
                ),
              ),
            ],
          );

    return SizedBox(
      width: fullWidth ? double.infinity : null,
      height: height,
      child: OutlinedButton(
        onPressed: effectiveOnPressed,
        style: OutlinedButton.styleFrom(
          backgroundColor: effectiveOnPressed == null
              ? bg.withValues(alpha: 0.55)
              : bg,
          foregroundColor: fg,
          side: BorderSide(
            color: effectiveOnPressed == null
                ? borderColor.withValues(alpha: 0.45)
                : borderColor,
          ),
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(
              compact ? AppTokens.radiusSm : AppTokens.radiusMd,
            ),
          ),
          padding: EdgeInsets.symmetric(horizontal: compact ? 12 : 16),
          elevation: 0,
        ),
        child: child,
      ),
    );
  }
}
