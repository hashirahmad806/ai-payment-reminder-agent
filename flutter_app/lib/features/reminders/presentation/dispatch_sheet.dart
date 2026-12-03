import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';

import '../../../core/theme/app_theme.dart';
import '../../../core/theme/app_tokens.dart';
import '../../../core/utils/formatters.dart';
import '../../../shared/widgets/primary_button.dart';
import '../../../shared/widgets/state_views.dart';
import '../../../shared/widgets/status_badge.dart';
import '../domain/reminder_entities.dart';
import 'approval_sheet.dart';
import 'reminders_controller.dart';

/// S08 WhatsApp Dispatch Sheet defaulting to Dry-Run Preview with Meta Template toggle.
class DispatchSheet extends StatefulWidget {
  const DispatchSheet({
    super.key,
    required this.targetReminder,
    required this.approvedCount,
    required this.onCompleted,
  });

  final ReminderItem? targetReminder;
  final int approvedCount;
  final Future<void> Function(DispatchSummary summary) onCompleted;

  static Future<void> show(
    BuildContext context, {
    required ReminderItem? targetReminder,
    required int approvedCount,
    required Future<void> Function(DispatchSummary summary) onCompleted,
  }) {
    return showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      builder: (_) => DispatchSheet(
        targetReminder: targetReminder,
        approvedCount: approvedCount,
        onCompleted: onCompleted,
      ),
    );
  }

  @override
  State<DispatchSheet> createState() => _DispatchSheetState();
}

class _DispatchSheetState extends State<DispatchSheet> {
  bool _dryRun = true;
  bool _useTemplate = false;
  late final TextEditingController _templateController;
  late final TextEditingController _localeController;
  DispatchSummary? _result;
  String? _error;

  @override
  void initState() {
    super.initState();
    _templateController = TextEditingController();
    _localeController = TextEditingController(text: 'en_US');
  }

  @override
  void dispose() {
    _templateController.dispose();
    _localeController.dispose();
    super.dispose();
  }

  bool get _isTargetApproved {
    final t = widget.targetReminder;
    if (t == null) return widget.approvedCount > 0;
    return t.status.toLowerCase() == 'approved';
  }

  bool get _isTargetFailed =>
      widget.targetReminder?.status.toLowerCase() == 'failed';

  bool get _isTargetSent =>
      widget.targetReminder?.status.toLowerCase() == 'sent';

  Future<void> _dispatch() async {
    setState(() => _error = null);
    final outcome = await context.read<RemindersController>().dispatch(
          dryRun: _dryRun,
          reminderId: widget.targetReminder?.reminderId,
          templateName: _useTemplate ? _templateController.text.trim() : null,
          languageCode: _localeController.text.trim(),
        );
    if (!mounted) return;
    if (outcome.error != null || outcome.result == null) {
      setState(() => _error = outcome.error ?? 'Dispatch failed.');
      return;
    }
    setState(() => _result = outcome.result);
    await widget.onCompleted(outcome.result!);
  }

  @override
  Widget build(BuildContext context) {
    final controller = context.watch<RemindersController>();
    final target = widget.targetReminder;
    final bottomInset = MediaQuery.of(context).viewInsets.bottom;

    return Padding(
      padding: EdgeInsets.fromLTRB(20, 12, 20, 20 + bottomInset),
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
                        target != null
                            ? 'WhatsApp Dispatch — #${target.reminderId}'
                            : 'Batch WhatsApp Dispatch',
                        style: const TextStyle(
                          fontSize: 17,
                          fontWeight: FontWeight.w700,
                          color: AppTokens.ink,
                        ),
                      ),
                      const SizedBox(height: 2),
                      const Text(
                        'Always verify Dry-Run Preview before sending live.',
                        style: TextStyle(fontSize: 11, color: AppTokens.inkMuted),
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

            if (target != null)
              Container(
                padding: const EdgeInsets.all(14),
                decoration: BoxDecoration(
                  color: AppTokens.surfaceSubtle,
                  borderRadius: BorderRadius.circular(12),
                  border: Border.all(color: AppTokens.border),
                ),
                child: Row(
                  children: [
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Row(
                            children: [
                              Flexible(
                                child: Text(
                                  target.customerName,
                                  style: const TextStyle(
                                    fontSize: 14,
                                    fontWeight: FontWeight.w700,
                                  ),
                                ),
                              ),
                              const SizedBox(width: 8),
                              StatusBadge(status: target.status),
                            ],
                          ),
                          const SizedBox(height: 4),
                          Text(
                            '${AppFormatters.formatPhoneDisplay(target.phone)} · ${target.invoiceNumber}',
                            style: AppTheme.monoStyle(
                              fontSize: 11,
                              color: AppTokens.inkMuted,
                            ),
                          ),
                        ],
                      ),
                    ),
                    Text(
                      AppFormatters.formatPkr(target.amount),
                      style: AppTheme.monoStyle(
                        fontSize: 13,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                  ],
                ),
              )
            else
              Container(
                padding: const EdgeInsets.all(14),
                decoration: BoxDecoration(
                  color: AppTokens.surfaceSubtle,
                  borderRadius: BorderRadius.circular(12),
                  border: Border.all(color: AppTokens.border),
                ),
                child: Text(
                  'Targeting ${widget.approvedCount} reminder(s) currently in approved status.',
                  style: const TextStyle(
                    fontSize: 13,
                    color: AppTokens.inkSecondary,
                  ),
                ),
              ),
            const SizedBox(height: AppTokens.space12),

            // Mode Segmented Switch (Dry-Run default)
            Container(
              padding: const EdgeInsets.all(4),
              decoration: BoxDecoration(
                color: AppTokens.surfaceSubtle,
                borderRadius: BorderRadius.circular(AppTokens.radiusMd),
                border: Border.all(color: AppTokens.border),
              ),
              child: Row(
                children: [
                  Expanded(
                    child: _ModeTab(
                      label: 'Dry-Run Preview',
                      selected: _dryRun,
                      isLive: false,
                      onTap: () => setState(() => _dryRun = true),
                    ),
                  ),
                  const SizedBox(width: 4),
                  Expanded(
                    child: _ModeTab(
                      label: 'Live WhatsApp Send',
                      selected: !_dryRun,
                      isLive: true,
                      onTap: () => setState(() => _dryRun = false),
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(height: AppTokens.space12),

            // Format Switch: Reminder Text vs Meta Template
            Wrap(
              alignment: WrapAlignment.spaceBetween,
              crossAxisAlignment: WrapCrossAlignment.center,
              spacing: 8,
              runSpacing: 8,
              children: [
                const Text(
                  'Message Format',
                  style: TextStyle(
                    fontSize: 12,
                    fontWeight: FontWeight.w600,
                    color: AppTokens.ink,
                  ),
                ),
                ToggleButtons(
                  isSelected: [!_useTemplate, _useTemplate],
                  borderRadius: BorderRadius.circular(8),
                  constraints: const BoxConstraints(minHeight: 32, minWidth: 88),
                  selectedColor: AppTokens.primaryInk,
                  fillColor: AppTokens.primarySoft,
                  borderColor: AppTokens.border,
                  selectedBorderColor: AppTokens.primaryBorder,
                  onPressed: (idx) {
                    setState(() {
                      _useTemplate = idx == 1;
                      if (_useTemplate && _templateController.text.isEmpty) {
                        _templateController.text = 'hello_world';
                      }
                    });
                  },
                  children: const [
                    Padding(
                      padding: EdgeInsets.symmetric(horizontal: 10),
                      child: Text('Reminder Text', style: TextStyle(fontSize: 11, fontWeight: FontWeight.w600)),
                    ),
                    Padding(
                      padding: EdgeInsets.symmetric(horizontal: 10),
                      child: Text('Meta Template', style: TextStyle(fontSize: 11, fontWeight: FontWeight.w600)),
                    ),
                  ],
                ),
              ],
            ),

            if (_useTemplate) ...[
              const SizedBox(height: 10),
              Row(
                children: [
                  Expanded(
                    flex: 3,
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          mainAxisAlignment: MainAxisAlignment.spaceBetween,
                          children: [
                            const Text(
                              'Template Name',
                              style: TextStyle(fontSize: 11, fontWeight: FontWeight.w600),
                            ),
                            GestureDetector(
                              onTap: () => setState(() {
                                _templateController.text = 'hello_world';
                                _localeController.text = 'en_US';
                              }),
                              child: const Text(
                                'Use hello_world',
                                style: TextStyle(
                                  fontSize: 11,
                                  fontWeight: FontWeight.w600,
                                  color: AppTokens.primaryInk,
                                ),
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: 4),
                        TextField(
                          controller: _templateController,
                          style: AppTheme.monoStyle(fontSize: 12),
                          decoration: const InputDecoration(hintText: 'hello_world'),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    flex: 2,
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        const Text(
                          'Locale',
                          style: TextStyle(fontSize: 11, fontWeight: FontWeight.w600),
                        ),
                        const SizedBox(height: 4),
                        TextField(
                          controller: _localeController,
                          style: AppTheme.monoStyle(fontSize: 12),
                          decoration: const InputDecoration(hintText: 'en_US'),
                        ),
                      ],
                    ),
                  ),
                ],
              ),
            ] else if (!_dryRun) ...[
              const SizedBox(height: 10),
              Container(
                padding: const EdgeInsets.all(10),
                decoration: BoxDecoration(
                  color: AppTokens.warningSoft,
                  borderRadius: BorderRadius.circular(10),
                  border: Border.all(color: AppTokens.warningBorder),
                ),
                child: const Text(
                  'Live free-form text requires an active 24h customer reply window on WhatsApp. Outside 24h, switch to Meta Template (e.g. hello_world).',
                  style: TextStyle(fontSize: 11, color: AppTokens.warningInk),
                ),
              ),
            ],

            if (_isTargetFailed && target != null) ...[
              const SizedBox(height: AppTokens.space12),
              Container(
                padding: const EdgeInsets.all(12),
                decoration: BoxDecoration(
                  color: AppTokens.dangerSoft,
                  borderRadius: BorderRadius.circular(12),
                  border: Border.all(color: AppTokens.dangerBorder),
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      'Reminder #${target.reminderId} failed previously and must be re-approved before retrying.',
                      style: const TextStyle(
                        fontSize: 12,
                        color: AppTokens.dangerInk,
                      ),
                    ),
                    const SizedBox(height: 8),
                    PayPulseButton(
                      label: 'Re-approve #${target.reminderId} for Retry',
                      variant: AppButtonVariant.secondary,
                      compact: true,
                      onPressed: () {
                        Navigator.of(context).pop();
                        ApprovalSheet.show(
                          context,
                          reminder: target,
                          onCompleted: (_, _) async {},
                        );
                      },
                    ),
                  ],
                ),
              ),
            ],

            if (_isTargetSent && target != null) ...[
              const SizedBox(height: AppTokens.space12),
              Container(
                padding: const EdgeInsets.all(12),
                decoration: BoxDecoration(
                  color: AppTokens.primarySoft,
                  borderRadius: BorderRadius.circular(12),
                  border: Border.all(color: AppTokens.primaryBorder),
                ),
                child: Text(
                  'Reminder #${target.reminderId} has already been accepted by WhatsApp Cloud API.',
                  style: const TextStyle(
                    fontSize: 12,
                    color: AppTokens.primaryInk,
                  ),
                ),
              ),
            ],

            if (_error != null) ...[
              const SizedBox(height: AppTokens.space12),
              Container(
                padding: const EdgeInsets.all(10),
                decoration: BoxDecoration(
                  color: AppTokens.dangerSoft,
                  borderRadius: BorderRadius.circular(10),
                  border: Border.all(color: AppTokens.dangerBorder),
                ),
                child: Text(
                  _error!,
                  style: const TextStyle(fontSize: 12, color: AppTokens.dangerInk),
                ),
              ),
            ],

            if (_result != null) ...[
              const SizedBox(height: AppTokens.space12),
              Container(
                padding: const EdgeInsets.all(12),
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
                        Text(
                          _result!.dryRun
                              ? 'Dry-Run Summary'
                              : 'Meta API Dispatch Summary',
                          style: const TextStyle(
                            fontSize: 12,
                            fontWeight: FontWeight.w700,
                          ),
                        ),
                        Text(
                          'Total ${_result!.total} · Sent ${_result!.sent} · Failed ${_result!.failed}',
                          style: AppTheme.monoStyle(fontSize: 11),
                        ),
                      ],
                    ),
                    if (_result!.results.isNotEmpty) const SizedBox(height: 8),
                    ..._result!.results.map(
                      (row) => Padding(
                        padding: const EdgeInsets.only(top: 6),
                        child: Container(
                          padding: const EdgeInsets.all(10),
                          decoration: BoxDecoration(
                            color: AppTokens.surface,
                            borderRadius: BorderRadius.circular(8),
                            border: Border.all(color: AppTokens.border),
                          ),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Row(
                                children: [
                                  Expanded(
                                    child: Text(
                                      '#${row.reminderId} · ${row.customerName}',
                                      maxLines: 1,
                                      overflow: TextOverflow.ellipsis,
                                      style: const TextStyle(
                                        fontSize: 12,
                                        fontWeight: FontWeight.w700,
                                      ),
                                    ),
                                  ),
                                  const SizedBox(width: 8),
                                  StatusBadge(
                                    status: row.deliveryStatus ?? row.status,
                                  ),
                                ],
                              ),
                              if (row.messageId != null) ...[
                                const SizedBox(height: 4),
                                Text(
                                  'wamid: ${row.messageId}',
                                  style: AppTheme.monoStyle(
                                    fontSize: 10,
                                    color: AppTokens.primaryInk,
                                  ),
                                ),
                              ],
                              if (row.deliveryNote != null) ...[
                                const SizedBox(height: 4),
                                Text(
                                  row.deliveryNote!,
                                  style: const TextStyle(
                                    fontSize: 11,
                                    color: AppTokens.warningInk,
                                  ),
                                ),
                              ],
                              if (row.error != null) ...[
                                const SizedBox(height: 4),
                                Text(
                                  row.error!,
                                  style: const TextStyle(
                                    fontSize: 11,
                                    color: AppTokens.dangerInk,
                                  ),
                                ),
                              ],
                            ],
                          ),
                        ),
                      ),
                    ),
                  ],
                ),
              ),
            ],
            const SizedBox(height: AppTokens.space16),

            PayPulseButton(
              label: _dryRun ? 'Run Dry-Run Preview' : 'Send Live WhatsApp',
              loading: controller.dispatching,
              onPressed: _isTargetApproved ? _dispatch : null,
            ),
          ],
        ),
      ),
    );
  }
}

class _ModeTab extends StatelessWidget {
  const _ModeTab({
    required this.label,
    required this.selected,
    required this.isLive,
    required this.onTap,
  });

  final String label;
  final bool selected;
  final bool isLive;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final bg = !selected
        ? Colors.transparent
        : (isLive ? AppTokens.primary : AppTokens.surface);
    final fg = !selected
        ? AppTokens.inkMuted
        : (isLive ? Colors.white : AppTokens.ink);

    return GestureDetector(
      onTap: onTap,
      child: Container(
        height: 38,
        alignment: Alignment.center,
        decoration: BoxDecoration(
          color: bg,
          borderRadius: BorderRadius.circular(7),
        ),
        child: Text(
          label,
          style: TextStyle(
            fontSize: 12,
            fontWeight: FontWeight.w600,
            color: fg,
          ),
        ),
      ),
    );
  }
}
