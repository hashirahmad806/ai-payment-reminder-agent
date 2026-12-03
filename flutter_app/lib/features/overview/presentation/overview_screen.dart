import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';

import '../../../core/theme/app_theme.dart';
import '../../../core/theme/app_tokens.dart';
import '../../../core/utils/formatters.dart';
import '../../../shared/widgets/paypulse_card.dart';
import '../../../shared/widgets/primary_button.dart';
import '../../../shared/widgets/state_views.dart';
import '../../../shared/widgets/status_badge.dart';
import '../../connection/presentation/connection_controller.dart';
import 'overview_controller.dart';

/// S03 Overview Dashboard + S04 Empty State + S13 Recovery View.
class OverviewScreen extends StatelessWidget {
  const OverviewScreen({
    super.key,
    required this.onRefreshAll,
    required this.onCreateDraftsTap,
    required this.onQuickDryRunTap,
    required this.onOpenDueQueue,
    required this.onOpenConnection,
  });

  final Future<void> Function() onRefreshAll;
  final VoidCallback onCreateDraftsTap;
  final VoidCallback onQuickDryRunTap;
  final VoidCallback onOpenDueQueue;
  final VoidCallback onOpenConnection;

  @override
  Widget build(BuildContext context) {
    final overview = context.watch<OverviewController>();
    final conn = context.watch<ConnectionController>();

    if (conn.authRequired) {
      return ListView(
        padding: const EdgeInsets.all(AppTokens.space16),
        children: [
          ErrorRecoveryCard(
            title: 'X-API-Key Required (401)',
            message:
                'Your backend has APP_API_KEY enabled. Enter your X-API-Key in Connection Settings to load live data.',
            retryLabel: 'Configure X-API-Key',
            onRetry: onOpenConnection,
            secondaryLabel: 'Retry /health',
            onSecondary: onRefreshAll,
          ),
        ],
      );
    }

    if (overview.loading && overview.summary == null) {
      return ListView(
        padding: const EdgeInsets.all(AppTokens.space16),
        children: const [SkeletonCardList(itemCount: 3)],
      );
    }

    if (overview.error != null && overview.summary == null) {
      return ListView(
        padding: const EdgeInsets.all(AppTokens.space16),
        children: [
          ErrorRecoveryCard(
            title: 'Could Not Load Overview',
            message: overview.error!,
            onRetry: onRefreshAll,
            secondaryLabel: 'Connection Settings',
            onSecondary: onOpenConnection,
          ),
        ],
      );
    }

    final report = overview.summary;
    if (report == null) {
      return const SizedBox.shrink();
    }

    final sentCount = report.remindersByStatus['sent'] ?? 0;
    final failedCount = report.remindersByStatus['failed'] ?? 0;
    final overduePayments = report.paymentsByStatus['overdue'] ?? 0;
    final pendingPayments = report.paymentsByStatus['pending'] ?? 0;
    final paidPayments = report.paymentsByStatus['paid'] ?? 0;

    return RefreshIndicator(
      color: AppTokens.primary,
      onRefresh: onRefreshAll,
      child: ListView(
        padding: const EdgeInsets.all(AppTokens.space16),
        children: [
          // Hero Outstanding Card
          Container(
            padding: const EdgeInsets.all(18),
            decoration: BoxDecoration(
              color: AppTokens.ink,
              borderRadius: BorderRadius.circular(AppTokens.radiusCard),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    const Expanded(
                      child: Text(
                        'TOTAL OUTSTANDING',
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: TextStyle(
                          fontSize: 11,
                          fontWeight: FontWeight.w600,
                          color: Color(0xFF94A3B8),
                          letterSpacing: 0.7,
                        ),
                      ),
                    ),
                    const SizedBox(width: 8),
                    StatusBadge(
                      status: conn.isHealthy ? 'healthy' : 'pending',
                      labelOverride: conn.isHealthy ? 'API Ready' : 'Check API',
                    ),
                  ],
                ),
                const SizedBox(height: 8),
                Text(
                  AppFormatters.formatPkr(report.totalOutstandingAmount),
                  style: AppTheme.monoStyle(
                    fontSize: 25,
                    fontWeight: FontWeight.w700,
                    color: Colors.white,
                  ),
                ),
                const SizedBox(height: 6),
                Text(
                  '${report.totalPayments} Invoices · $overduePayments Overdue · $pendingPayments Pending · $paidPayments Paid',
                  style: const TextStyle(
                    fontSize: 12,
                    color: Color(0xFFCBD5E1),
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: AppTokens.space12),

          if (report.totalReminders == 0) ...[
            EmptyStateCard(
              icon: Icons.mark_chat_unread_outlined,
              title: 'No Reminder Drafts Yet',
              message:
                  'Scan overdue, due-today, and upcoming invoices to prepare WhatsApp reminder drafts for human approval.',
              actionLabel: 'Scan Unpaid Invoices',
              onAction: onOpenDueQueue,
            ),
            const SizedBox(height: AppTokens.space12),
          ],

          // 2x2 KPI Grid
          Row(
            children: [
              Expanded(
                child: _KpiTile(
                  label: 'Pending Approval',
                  value: '${report.pendingApprovalCount}',
                  badgeStatus: 'pending',
                  badgeText: 'Needs Review',
                ),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: _KpiTile(
                  label: 'Approved Ready',
                  value: '${report.approvedReadyToSendCount}',
                  badgeStatus: 'approved',
                  badgeText: 'Ready',
                ),
              ),
            ],
          ),
          const SizedBox(height: 10),
          Row(
            children: [
              Expanded(
                child: _KpiTile(
                  label: 'WhatsApp Sent',
                  value: '$sentCount',
                  badgeStatus: 'sent',
                  badgeText: 'Accepted',
                ),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: _KpiTile(
                  label: 'Failed Sends',
                  value: '$failedCount',
                  badgeStatus: 'failed',
                  badgeText: failedCount > 0 ? 'Needs Retry' : 'Clear',
                ),
              ),
            ],
          ),
          const SizedBox(height: AppTokens.space12),

          // Quick Actions Card
          PayPulseCard(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Text(
                      'Quick Actions',
                      style: TextStyle(
                        fontSize: 14,
                        fontWeight: FontWeight.w700,
                        color: AppTokens.ink,
                      ),
                    ),
                    Text(
                      'Human-gated',
                      style: TextStyle(
                        fontSize: 11,
                        color: AppTokens.inkMuted,
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: AppTokens.space12),
                PayPulseButton(
                  label: 'Review Due Queue & Drafts',
                  icon: Icons.schedule_rounded,
                  onPressed: onCreateDraftsTap,
                ),
                const SizedBox(height: AppTokens.space8),
                PayPulseButton(
                  label: 'Dry-Run Approved Batch (${report.approvedReadyToSendCount})',
                  variant: AppButtonVariant.secondary,
                  icon: Icons.visibility_outlined,
                  onPressed: onQuickDryRunTap,
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _KpiTile extends StatelessWidget {
  const _KpiTile({
    required this.label,
    required this.value,
    required this.badgeStatus,
    required this.badgeText,
  });

  final String label;
  final String value;
  final String badgeStatus;
  final String badgeText;

  @override
  Widget build(BuildContext context) {
    return PayPulseCard(
      padding: const EdgeInsets.all(14),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            label,
            style: const TextStyle(
              fontSize: 11,
              fontWeight: FontWeight.w500,
              color: AppTokens.inkMuted,
            ),
          ),
          const SizedBox(height: 6),
          Text(
            value,
            style: AppTheme.monoStyle(
              fontSize: 22,
              fontWeight: FontWeight.w700,
            ),
          ),
          const SizedBox(height: 8),
          StatusBadge(status: badgeStatus, labelOverride: badgeText),
        ],
      ),
    );
  }
}
