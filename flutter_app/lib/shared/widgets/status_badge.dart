import 'package:material_ui/material_ui.dart';

import '../../core/theme/app_tokens.dart';
import '../../core/utils/formatters.dart';

class _BadgePalette {
  const _BadgePalette({
    required this.fill,
    required this.border,
    required this.ink,
  });

  final Color fill;
  final Color border;
  final Color ink;
}

/// Semantic pill badge with 6dp dot matching Payment/Reminder statuses.
class StatusBadge extends StatelessWidget {
  const StatusBadge({
    super.key,
    required this.status,
    this.labelOverride,
  });

  final String status;
  final String? labelOverride;

  static _BadgePalette _paletteFor(String status) {
    switch (status.trim().toLowerCase()) {
      case 'overdue':
      case 'failed':
      case 'rejected':
        return const _BadgePalette(
          fill: AppTokens.dangerSoft,
          border: AppTokens.dangerBorder,
          ink: AppTokens.dangerInk,
        );
      case 'pending':
      case 'due_today':
      case 'due today':
        return const _BadgePalette(
          fill: AppTokens.warningSoft,
          border: AppTokens.warningBorder,
          ink: AppTokens.warningInk,
        );
      case 'approved':
      case 'upcoming':
      case 'dry_run':
      case 'accepted':
      case 'mock_sent':
      case 'mock sent':
        return const _BadgePalette(
          fill: AppTokens.infoSoft,
          border: AppTokens.infoBorder,
          ink: AppTokens.infoInk,
        );
      case 'sent':
      case 'delivered':
      case 'read':
      case 'paid':
      case 'healthy':
        return const _BadgePalette(
          fill: AppTokens.primarySoft,
          border: AppTokens.primaryBorder,
          ink: AppTokens.primaryInk,
        );
      default:
        return const _BadgePalette(
          fill: AppTokens.surfaceSubtle,
          border: AppTokens.border,
          ink: AppTokens.inkSecondary,
        );
    }
  }

  @override
  Widget build(BuildContext context) {
    final palette = _paletteFor(status);
    final label = labelOverride ?? AppFormatters.statusLabel(status);

    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 4),
      decoration: BoxDecoration(
        color: palette.fill,
        borderRadius: BorderRadius.circular(AppTokens.radiusPill),
        border: Border.all(color: palette.border),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Container(
            width: 6,
            height: 6,
            decoration: BoxDecoration(
              color: palette.ink,
              shape: BoxShape.circle,
            ),
          ),
          const SizedBox(width: 5),
          Flexible(
            child: Text(
              label,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: TextStyle(
                fontSize: 11,
                fontWeight: FontWeight.w600,
                color: palette.ink,
                height: 1.1,
              ),
            ),
          ),
        ],
      ),
    );
  }
}
