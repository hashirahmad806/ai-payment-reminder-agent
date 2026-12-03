import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';

import '../../../core/theme/app_theme.dart';
import '../../../core/theme/app_tokens.dart';
import '../../../core/utils/formatters.dart';
import '../../../shared/widgets/primary_button.dart';
import '../../../shared/widgets/state_views.dart';
import '../../../shared/widgets/status_badge.dart';
import '../domain/reminder_entities.dart';
import 'reminders_controller.dart';

/// S07 Human Approval Bottom Sheet enforcing reviewer_confirmed=true before submission.
class ApprovalSheet extends StatefulWidget {
  const ApprovalSheet({
    super.key,
    required this.reminder,
    required this.onCompleted,
  });

  final ReminderItem reminder;
  final Future<void> Function(String decision, ApprovalResponse response) onCompleted;

  static Future<void> show(
    BuildContext context, {
    required ReminderItem reminder,
    required Future<void> Function(String decision, ApprovalResponse response) onCompleted,
  }) {
    return showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      builder: (_) => ApprovalSheet(
        reminder: reminder,
        onCompleted: onCompleted,
      ),
    );
  }

  @override
  State<ApprovalSheet> createState() => _ApprovalSheetState();
}

class _ApprovalSheetState extends State<ApprovalSheet> {
  bool _confirmed = false;
  String? _error;

  bool get _isRetryFailed => widget.reminder.status.toLowerCase() == 'failed';

  Future<void> _submit(String decision) async {
    setState(() => _error = null);
    final outcome = await context.read<RemindersController>().submitApproval(
          reminderId: widget.reminder.reminderId,
          decision: decision,
          reviewerConfirmed: _confirmed,
          allowRetryFailed: _isRetryFailed && decision == 'approved',
        );
    if (!mounted) return;
    if (outcome.error != null || outcome.result == null) {
      setState(() => _error = outcome.error ?? 'Failed to record decision.');
      return;
    }
    Navigator.of(context).pop();
    await widget.onCompleted(decision, outcome.result!);
  }

  @override
  Widget build(BuildContext context) {
    final controller = context.watch<RemindersController>();
    final item = widget.reminder;

    return Padding(
      padding: const EdgeInsets.fromLTRB(20, 12, 20, 24),
      child: SingleChildScrollView(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            const SheetHandle(),
            Row(
              children: [
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        _isRetryFailed
                            ? 'Re-approve Failed Reminder #${item.reminderId}'
                            : 'Human Approval — #${item.reminderId}',
                        style: const TextStyle(
                          fontSize: 17,
                          fontWeight: FontWeight.w700,
                          color: AppTokens.ink,
                        ),
                      ),
                      const SizedBox(height: 2),
                      const Text(
                        'Explicit human verification is required before WhatsApp dispatch.',
                        style: TextStyle(
                          fontSize: 11,
                          color: AppTokens.inkMuted,
                        ),
                      ),
                    ],
                  ),
                ),
                IconButton(
                  onPressed: () => Navigator.of(context).pop(),
                  icon: const Icon(Icons.close_rounded),
                ),
              ],
            ),
            const SizedBox(height: AppTokens.space12),

            Container(
              padding: const EdgeInsets.all(14),
              decoration: BoxDecoration(
                color: AppTokens.surfaceSubtle,
                borderRadius: BorderRadius.circular(12),
                border: Border.all(color: AppTokens.border),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Expanded(
                        child: Text(
                          item.customerName,
                          style: const TextStyle(
                            fontSize: 14,
                            fontWeight: FontWeight.w700,
                          ),
                        ),
                      ),
                      Text(
                        AppFormatters.formatPkr(item.amount),
                        style: AppTheme.monoStyle(
                          fontSize: 13,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 6),
                  Row(
                    children: [
                      Expanded(
                        child: Text(
                          '${AppFormatters.formatPhoneDisplay(item.phone)} · ${item.invoiceNumber}',
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: AppTheme.monoStyle(
                            fontSize: 11,
                            color: AppTokens.inkMuted,
                          ),
                        ),
                      ),
                      const SizedBox(width: 8),
                      StatusBadge(status: item.reminderType),
                    ],
                  ),
                ],
              ),
            ),

            if (item.message != null && item.message!.trim().isNotEmpty) ...[
              const SizedBox(height: AppTokens.space12),
              const Text(
                'Draft WhatsApp Message',
                style: TextStyle(
                  fontSize: 12,
                  fontWeight: FontWeight.w600,
                  color: AppTokens.inkSecondary,
                ),
              ),
              const SizedBox(height: 6),
              Container(
                padding: const EdgeInsets.all(12),
                decoration: BoxDecoration(
                  color: AppTokens.surface,
                  borderRadius: BorderRadius.circular(12),
                  border: Border.all(color: AppTokens.border),
                ),
                child: Text(
                  item.message!,
                  style: const TextStyle(
                    fontSize: 13,
                    color: AppTokens.inkSecondary,
                    height: 1.45,
                  ),
                ),
              ),
            ],
            const SizedBox(height: AppTokens.space12),

            InkWell(
              onTap: () => setState(() => _confirmed = !_confirmed),
              borderRadius: BorderRadius.circular(AppTokens.radiusMd),
              child: Container(
                padding: const EdgeInsets.all(10),
                decoration: BoxDecoration(
                  color: _confirmed ? AppTokens.primarySoft : AppTokens.surface,
                  borderRadius: BorderRadius.circular(AppTokens.radiusMd),
                  border: Border.all(
                    color: _confirmed
                        ? AppTokens.primaryBorder
                        : AppTokens.border,
                  ),
                ),
                child: Row(
                  children: [
                    Checkbox(
                      value: _confirmed,
                      activeColor: AppTokens.primary,
                      onChanged: (v) => setState(() => _confirmed = v ?? false),
                    ),
                    const Expanded(
                      child: Text(
                        'I confirm I reviewed the recipient phone, PKR amount, and draft text (reviewer_confirmed=true).',
                        style: TextStyle(
                          fontSize: 12,
                          fontWeight: FontWeight.w500,
                          color: AppTokens.ink,
                        ),
                      ),
                    ),
                  ],
                ),
              ),
            ),

            if (_error != null) ...[
              const SizedBox(height: AppTokens.space12),
              Container(
                padding: const EdgeInsets.all(10),
                decoration: BoxDecoration(
                  color: AppTokens.dangerSoft,
                  borderRadius: BorderRadius.circular(AppTokens.radiusMd),
                  border: Border.all(color: AppTokens.dangerBorder),
                ),
                child: Text(
                  _error!,
                  style: const TextStyle(
                    fontSize: 12,
                    color: AppTokens.dangerInk,
                  ),
                ),
              ),
            ],
            const SizedBox(height: AppTokens.space16),

            Row(
              children: [
                if (!_isRetryFailed) ...[
                  Expanded(
                    child: PayPulseButton(
                      label: 'Reject',
                      variant: AppButtonVariant.dangerSoft,
                      loading: controller.submittingApproval,
                      onPressed: _confirmed ? () => _submit('rejected') : null,
                    ),
                  ),
                  const SizedBox(width: 10),
                ],
                Expanded(
                  flex: 2,
                  child: PayPulseButton(
                    label: _isRetryFailed ? 'Re-approve for Retry' : 'Approve Reminder',
                    loading: controller.submittingApproval,
                    onPressed: _confirmed ? () => _submit('approved') : null,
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
