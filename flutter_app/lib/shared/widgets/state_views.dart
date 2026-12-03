import 'package:material_ui/material_ui.dart';

import '../../core/theme/app_tokens.dart';
import 'paypulse_card.dart';
import 'primary_button.dart';

/// Top pill indicator inside modal bottom sheets.
class SheetHandle extends StatelessWidget {
  const SheetHandle({super.key});

  @override
  Widget build(BuildContext context) {
    return Center(
      child: Container(
        width: 36,
        height: 4,
        margin: const EdgeInsets.only(bottom: 12),
        decoration: BoxDecoration(
          color: AppTokens.borderStrong,
          borderRadius: BorderRadius.circular(AppTokens.radiusPill),
        ),
      ),
    );
  }
}

/// Clean empty state card guiding the operator to the next action.
class EmptyStateCard extends StatelessWidget {
  const EmptyStateCard({
    super.key,
    required this.icon,
    required this.title,
    required this.message,
    this.actionLabel,
    this.onAction,
  });

  final IconData icon;
  final String title;
  final String message;
  final String? actionLabel;
  final VoidCallback? onAction;

  @override
  Widget build(BuildContext context) {
    return PayPulseCard(
      padding: const EdgeInsets.all(AppTokens.space24),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Container(
            width: 52,
            height: 52,
            decoration: BoxDecoration(
              color: AppTokens.primarySoft,
              borderRadius: BorderRadius.circular(14),
            ),
            child: Icon(icon, color: AppTokens.primary, size: 24),
          ),
          const SizedBox(height: AppTokens.space12),
          Text(
            title,
            textAlign: TextAlign.center,
            style: const TextStyle(
              fontSize: 15,
              fontWeight: FontWeight.w700,
              color: AppTokens.ink,
            ),
          ),
          const SizedBox(height: AppTokens.space8),
          Text(
            message,
            textAlign: TextAlign.center,
            style: const TextStyle(
              fontSize: 13,
              color: AppTokens.inkMuted,
              height: 1.45,
            ),
          ),
          if (actionLabel != null && onAction != null) ...[
            const SizedBox(height: AppTokens.space16),
            PayPulseButton(label: actionLabel!, onPressed: onAction),
          ],
        ],
      ),
    );
  }
}

/// Recovery state card for Render cold starts, 401 auth errors, or offline failures.
class ErrorRecoveryCard extends StatelessWidget {
  const ErrorRecoveryCard({
    super.key,
    required this.title,
    required this.message,
    required this.onRetry,
    this.retryLabel = 'Retry Connection',
    this.secondaryLabel,
    this.onSecondary,
  });

  final String title;
  final String message;
  final VoidCallback onRetry;
  final String retryLabel;
  final String? secondaryLabel;
  final VoidCallback? onSecondary;

  @override
  Widget build(BuildContext context) {
    return PayPulseCard(
      padding: const EdgeInsets.all(AppTokens.space24),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Container(
            width: 52,
            height: 52,
            decoration: BoxDecoration(
              color: AppTokens.dangerSoft,
              borderRadius: BorderRadius.circular(14),
              border: Border.all(color: AppTokens.dangerBorder),
            ),
            child: const Icon(
              Icons.error_outline_rounded,
              color: AppTokens.danger,
              size: 26,
            ),
          ),
          const SizedBox(height: AppTokens.space12),
          Text(
            title,
            textAlign: TextAlign.center,
            style: const TextStyle(
              fontSize: 16,
              fontWeight: FontWeight.w700,
              color: AppTokens.ink,
            ),
          ),
          const SizedBox(height: AppTokens.space8),
          Text(
            message,
            textAlign: TextAlign.center,
            style: const TextStyle(
              fontSize: 13,
              color: AppTokens.inkMuted,
              height: 1.5,
            ),
          ),
          const SizedBox(height: AppTokens.space16),
          PayPulseButton(label: retryLabel, onPressed: onRetry),
          if (secondaryLabel != null && onSecondary != null) ...[
            const SizedBox(height: AppTokens.space8),
            PayPulseButton(
              label: secondaryLabel!,
              variant: AppButtonVariant.secondary,
              onPressed: onSecondary,
            ),
          ],
        ],
      ),
    );
  }
}

/// Structural skeleton loader placeholders avoiding raw circular spinners.
class SkeletonCardList extends StatelessWidget {
  const SkeletonCardList({super.key, this.itemCount = 3});

  final int itemCount;

  @override
  Widget build(BuildContext context) {
    return Column(
      children: List.generate(itemCount, (index) {
        return Padding(
          padding: EdgeInsets.only(bottom: index == itemCount - 1 ? 0 : 12),
          child: PayPulseCard(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Container(
                  height: 14,
                  width: 140,
                  decoration: BoxDecoration(
                    color: AppTokens.surfaceSubtle,
                    borderRadius: BorderRadius.circular(6),
                  ),
                ),
                const SizedBox(height: 10),
                Container(
                  height: 12,
                  width: double.infinity,
                  decoration: BoxDecoration(
                    color: AppTokens.surfaceSubtle,
                    borderRadius: BorderRadius.circular(6),
                  ),
                ),
                const SizedBox(height: 8),
                Container(
                  height: 12,
                  width: 210,
                  decoration: BoxDecoration(
                    color: AppTokens.surfaceSubtle,
                    borderRadius: BorderRadius.circular(6),
                  ),
                ),
              ],
            ),
          ),
        );
      }),
    );
  }
}
