import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';

import '../../../core/theme/app_theme.dart';
import '../../../core/theme/app_tokens.dart';
import '../../../core/utils/formatters.dart';
import '../../../shared/widgets/paypulse_card.dart';
import '../../../shared/widgets/primary_button.dart';
import '../../../shared/widgets/state_views.dart';
import '../../../shared/widgets/status_badge.dart';
import '../domain/reminder_entities.dart';
import 'approval_sheet.dart';
import 'dispatch_sheet.dart';
import 'reminders_controller.dart';

/// S06 Reminders Queue Screen + S09 Failed Reminder Recovery Banner.
class RemindersScreen extends StatelessWidget {
  const RemindersScreen({
    super.key,
    required this.onWorkspaceMutated,
  });

  final Future<void> Function(String toastMessage) onWorkspaceMutated;

  static const _statusFilters = [
    ('all', 'All'),
    ('pending', 'Pending'),
    ('approved', 'Approved'),
    ('failed', 'Failed'),
    ('sent', 'Sent'),
    ('rejected', 'Rejected'),
  ];

  @override
  Widget build(BuildContext context) {
    final controller = context.watch<RemindersController>();
    final hasFailed = controller.items.any((r) => r.status.toLowerCase() == 'failed');

    return RefreshIndicator(
      color: AppTokens.primary,
      onRefresh: () => controller.load(),
      child: ListView(
        padding: const EdgeInsets.all(AppTokens.space16),
        children: [
          SingleChildScrollView(
            scrollDirection: Axis.horizontal,
            child: Row(
              children: _statusFilters.map((entry) {
                final (key, label) = entry;
                final active = controller.statusFilter == key;
                return Padding(
                  padding: const EdgeInsets.only(right: 8),
                  child: ChoiceChip(
                    label: Text(label),
                    selected: active,
                    selectedColor: AppTokens.primarySoft,
                    backgroundColor: AppTokens.surface,
                    side: BorderSide(
                      color: active ? AppTokens.primaryBorder : AppTokens.border,
                    ),
                    labelStyle: TextStyle(
                      fontSize: 12,
                      fontWeight: FontWeight.w600,
                      color: active ? AppTokens.primaryInk : AppTokens.inkSecondary,
                    ),
                    onSelected: (_) => controller.setStatusFilter(key),
                  ),
                );
              }).toList(growable: false),
            ),
          ),
          const SizedBox(height: AppTokens.space12),

          if (controller.approvedCount > 0) ...[
            PayPulseButton(
              label: 'Dispatch Approved Batch (${controller.approvedCount})',
              icon: Icons.send_outlined,
              onPressed: () => DispatchSheet.show(
                context,
                targetReminder: null,
                approvedCount: controller.approvedCount,
                onCompleted: (summary) async {
                  await onWorkspaceMutated(
                    summary.dryRun
                        ? 'Dry-run checked ${summary.total} reminder(s).'
                        : 'WhatsApp dispatch finished: ${summary.sent} sent, ${summary.failed} failed.',
                  );
                },
              ),
            ),
            const SizedBox(height: AppTokens.space12),
          ],

          if (hasFailed && controller.statusFilter == 'failed') ...[
            Container(
              padding: const EdgeInsets.all(12),
              margin: const EdgeInsets.only(bottom: 12),
              decoration: BoxDecoration(
                color: AppTokens.dangerSoft,
                borderRadius: BorderRadius.circular(12),
                border: Border.all(color: AppTokens.dangerBorder),
              ),
              child: const Text(
                'Failed reminders can be re-approved below after confirming Render WhatsApp credentials and using Meta Template mode outside the 24h reply window.',
                style: TextStyle(fontSize: 12, color: AppTokens.dangerInk),
              ),
            ),
          ],

          if (controller.loading && controller.items.isEmpty)
            const SkeletonCardList(itemCount: 3)
          else if (controller.error != null && controller.items.isEmpty)
            ErrorRecoveryCard(
              title: 'Failed to Load Reminders',
              message: controller.error!,
              onRetry: () => controller.load(),
            )
          else if (controller.items.isEmpty)
            const EmptyStateCard(
              icon: Icons.inbox_outlined,
              title: 'No Reminders Found',
              message:
                  'Generate drafts from the Due Queue tab or change the status filter above.',
            )
          else
            ...controller.items.map(
              (item) => _ReminderCard(
                item: item,
                onReview: () => ApprovalSheet.show(
                  context,
                  reminder: item,
                  onCompleted: (decision, _) async {
                    await onWorkspaceMutated(
                      'Reminder #${item.reminderId} marked $decision.',
                    );
                  },
                ),
                onDispatch: () => DispatchSheet.show(
                  context,
                  targetReminder: item,
                  approvedCount: controller.approvedCount,
                  onCompleted: (summary) async {
                    await onWorkspaceMutated(
                      summary.dryRun
                          ? 'Dry-run preview complete for #${item.reminderId}.'
                          : 'WhatsApp send finished for #${item.reminderId}: ${summary.sent} sent, ${summary.failed} failed.',
                    );
                  },
                ),
              ),
            ),
        ],
      ),
    );
  }
}

class _ReminderCard extends StatelessWidget {
  const _ReminderCard({
    required this.item,
    required this.onReview,
    required this.onDispatch,
  });

  final ReminderItem item;
  final VoidCallback onReview;
  final VoidCallback onDispatch;

  @override
  Widget build(BuildContext context) {
    final normalizedStatus = item.status.toLowerCase();
    final isPending = normalizedStatus == 'pending';
    final isApproved = normalizedStatus == 'approved';
    final isFailed = normalizedStatus == 'failed';

    return Padding(
      padding: const EdgeInsets.only(bottom: 10),
      child: PayPulseCard(
        padding: const EdgeInsets.all(14),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        '#${item.reminderId} · ${item.customerName}',
                        style: const TextStyle(
                          fontSize: 14,
                          fontWeight: FontWeight.w700,
                          color: AppTokens.ink,
                        ),
                      ),
                      const SizedBox(height: 2),
                      Text(
                        '${item.invoiceNumber} · ${AppFormatters.formatPkr(item.amount)}',
                        style: AppTheme.monoStyle(
                          fontSize: 11,
                          color: AppTokens.inkMuted,
                        ),
                      ),
                    ],
                  ),
                ),
                Wrap(
                  spacing: 6,
                  runSpacing: 6,
                  children: [
                    StatusBadge(status: item.status),
                    if (item.deliveryStatus != null &&
                        item.deliveryStatus!.toLowerCase() != normalizedStatus)
                      StatusBadge(status: item.deliveryStatus!),
                  ],
                ),
              ],
            ),
            if (item.whatsappMessageId != null &&
                item.whatsappMessageId!.trim().isNotEmpty) ...[
              const SizedBox(height: 6),
              Text(
                'wamid: ${item.whatsappMessageId}',
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: AppTheme.monoStyle(
                  fontSize: 10,
                  color: AppTokens.infoInk,
                ),
              ),
            ],
            if (item.failureReason != null &&
                item.failureReason!.trim().isNotEmpty) ...[
              const SizedBox(height: 8),
              Container(
                width: double.infinity,
                padding: const EdgeInsets.all(10),
                decoration: BoxDecoration(
                  color: AppTokens.dangerSoft,
                  borderRadius: BorderRadius.circular(9),
                  border: Border.all(color: AppTokens.dangerBorder),
                ),
                child: Text(
                  item.failureReason!,
                  style: const TextStyle(
                    fontSize: 11,
                    color: AppTokens.dangerInk,
                    height: 1.4,
                  ),
                ),
              ),
            ],
            if (item.message != null && item.message!.trim().isNotEmpty) ...[
              const SizedBox(height: 10),
              Container(
                width: double.infinity,
                padding: const EdgeInsets.all(10),
                decoration: BoxDecoration(
                  color: AppTokens.surfaceSubtle,
                  borderRadius: BorderRadius.circular(9),
                ),
                child: Text(
                  item.message!,
                  maxLines: 3,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(
                    fontSize: 12,
                    color: AppTokens.inkSecondary,
                    height: 1.4,
                  ),
                ),
              ),
            ],
            const SizedBox(height: 10),
            Row(
              children: [
                if (isPending)
                  Expanded(
                    child: PayPulseButton(
                      label: 'Review & Approve',
                      compact: true,
                      onPressed: onReview,
                    ),
                  )
                else if (isFailed)
                  Expanded(
                    child: PayPulseButton(
                      label: 'Re-approve #${item.reminderId} for Retry',
                      variant: AppButtonVariant.dangerSoft,
                      compact: true,
                      onPressed: onReview,
                    ),
                  )
                else if (isApproved)
                  Expanded(
                    child: PayPulseButton(
                      label: 'Dispatch WhatsApp',
                      compact: true,
                      icon: Icons.send_rounded,
                      onPressed: onDispatch,
                    ),
                  )
                else
                  Expanded(
                    child: PayPulseButton(
                      label: 'View Details',
                      variant: AppButtonVariant.secondary,
                      compact: true,
                      onPressed: onDispatch,
                    ),
                  ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}
