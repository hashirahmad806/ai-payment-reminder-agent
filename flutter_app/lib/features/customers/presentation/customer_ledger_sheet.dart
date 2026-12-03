import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';

import '../../../core/theme/app_theme.dart';
import '../../../core/theme/app_tokens.dart';
import '../../../core/utils/formatters.dart';
import '../../../shared/widgets/paypulse_card.dart';
import '../../../shared/widgets/primary_button.dart';
import '../../../shared/widgets/state_views.dart';
import '../../../shared/widgets/status_badge.dart';
import 'customers_controller.dart';

/// S11 Customer Ledger Bottom Sheet displaying per-customer invoice history.
class CustomerLedgerSheet extends StatelessWidget {
  const CustomerLedgerSheet({
    super.key,
    required this.customerId,
    required this.onAskAgent,
  });

  final String customerId;
  final void Function(String customerName) onAskAgent;

  static Future<void> show(
    BuildContext context, {
    required String customerId,
    required void Function(String customerName) onAskAgent,
  }) {
    context.read<CustomersController>().openLedger(customerId);
    return showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      builder: (_) => CustomerLedgerSheet(
        customerId: customerId,
        onAskAgent: onAskAgent,
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final controller = context.watch<CustomersController>();
    final ledger = controller.selectedLedger;

    return Padding(
      padding: const EdgeInsets.fromLTRB(20, 12, 20, 24),
      child: ConstrainedBox(
        constraints: BoxConstraints(
          maxHeight: MediaQuery.of(context).size.height * 0.82,
        ),
        child: SingleChildScrollView(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              const SheetHandle(),
              if (controller.loadingLedger)
                const SkeletonCardList(itemCount: 2)
              else if (controller.ledgerError != null)
                ErrorRecoveryCard(
                  title: 'Failed to Load Ledger',
                  message: controller.ledgerError!,
                  onRetry: () => controller.openLedger(customerId),
                )
              else if (ledger != null) ...[
                Row(
                  children: [
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            ledger.customer.fullName,
                            style: const TextStyle(
                              fontSize: 17,
                              fontWeight: FontWeight.w700,
                              color: AppTokens.ink,
                            ),
                          ),
                          const SizedBox(height: 2),
                          Text(
                            '${ledger.customer.customerId} · ${AppFormatters.formatPhoneDisplay(ledger.customer.phone)}',
                            style: AppTheme.monoStyle(
                              fontSize: 12,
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
                if (ledger.payments.isEmpty)
                  const EmptyStateCard(
                    icon: Icons.receipt_long_outlined,
                    title: 'No Payments Recorded',
                    message: 'No invoice records found for this customer.',
                  )
                else
                  ...ledger.payments.map(
                    (payment) => Padding(
                      padding: const EdgeInsets.only(bottom: 10),
                      child: PayPulseCard(
                        padding: const EdgeInsets.all(14),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Row(
                              mainAxisAlignment: MainAxisAlignment.spaceBetween,
                              children: [
                                Text(
                                  payment.invoiceNumber,
                                  style: AppTheme.monoStyle(
                                    fontSize: 13,
                                    fontWeight: FontWeight.w700,
                                  ),
                                ),
                                StatusBadge(status: payment.status),
                              ],
                            ),
                            const SizedBox(height: 8),
                            Row(
                              mainAxisAlignment: MainAxisAlignment.spaceBetween,
                              children: [
                                Text(
                                  'Due ${AppFormatters.formatDateLabel(payment.dueDate)}',
                                  style: const TextStyle(
                                    fontSize: 12,
                                    color: AppTokens.inkMuted,
                                  ),
                                ),
                                Text(
                                  AppFormatters.formatPkr(payment.amount),
                                  style: AppTheme.monoStyle(
                                    fontSize: 14,
                                    fontWeight: FontWeight.w700,
                                  ),
                                ),
                              ],
                            ),
                          ],
                        ),
                      ),
                    ),
                  ),
                const SizedBox(height: AppTokens.space8),
                PayPulseButton(
                  label: 'Ask AI Agent About ${ledger.customer.fullName}',
                  icon: Icons.smart_toy_outlined,
                  onPressed: () {
                    Navigator.of(context).pop();
                    onAskAgent(ledger.customer.fullName);
                  },
                ),
              ],
            ],
          ),
        ),
      ),
    );
  }
}
