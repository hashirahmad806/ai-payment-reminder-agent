import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';

import '../../../core/theme/app_theme.dart';
import '../../../core/theme/app_tokens.dart';
import '../../../core/utils/formatters.dart';
import '../../../shared/widgets/paypulse_card.dart';
import '../../../shared/widgets/state_views.dart';
import 'customer_ledger_sheet.dart';
import 'customers_controller.dart';

/// S10 Customers Directory Screen with search input and ledger drill-down.
class CustomersScreen extends StatefulWidget {
  const CustomersScreen({super.key, required this.onAskAgentForCustomer});

  final void Function(String customerName) onAskAgentForCustomer;

  @override
  State<CustomersScreen> createState() => _CustomersScreenState();
}

class _CustomersScreenState extends State<CustomersScreen> {
  late final TextEditingController _searchController;

  @override
  void initState() {
    super.initState();
    _searchController = TextEditingController(
      text: context.read<CustomersController>().query,
    );
  }

  @override
  void dispose() {
    _searchController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final controller = context.watch<CustomersController>();

    return RefreshIndicator(
      color: AppTokens.primary,
      onRefresh: () => controller.load(),
      child: ListView(
        padding: const EdgeInsets.all(AppTokens.space16),
        children: [
          TextField(
            controller: _searchController,
            onChanged: controller.updateSearch,
            decoration: InputDecoration(
              filled: true,
              fillColor: AppTokens.surfaceSubtle,
              hintText: 'Search name, customer ID, phone, email...',
              prefixIcon: const Icon(Icons.search_rounded, size: 20),
              suffixIcon: controller.query.isNotEmpty
                  ? IconButton(
                      onPressed: () {
                        _searchController.clear();
                        controller.updateSearch('');
                      },
                      icon: const Icon(Icons.close_rounded, size: 18),
                    )
                  : null,
            ),
          ),
          const SizedBox(height: AppTokens.space12),

          if (controller.loading && controller.customers.isEmpty)
            const SkeletonCardList(itemCount: 3)
          else if (controller.error != null && controller.customers.isEmpty)
            ErrorRecoveryCard(
              title: 'Failed to Load Customers',
              message: controller.error!,
              onRetry: () => controller.load(),
            )
          else if (controller.customers.isEmpty)
            const EmptyStateCard(
              icon: Icons.people_outline_rounded,
              title: 'No Matching Customers',
              message: 'Try clearing the search query or checking a different spelling.',
            )
          else
            ...controller.customers.map(
              (customer) => Padding(
                padding: const EdgeInsets.only(bottom: 10),
                child: PayPulseCard(
                  padding: const EdgeInsets.all(14),
                  onTap: () => CustomerLedgerSheet.show(
                    context,
                    customerId: customer.customerId,
                    onAskAgent: widget.onAskAgentForCustomer,
                  ),
                  child: Row(
                    children: [
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              customer.fullName,
                              style: const TextStyle(
                                fontSize: 14,
                                fontWeight: FontWeight.w700,
                                color: AppTokens.ink,
                              ),
                            ),
                            const SizedBox(height: 3),
                            Text(
                              '${customer.customerId} · ${AppFormatters.formatPhoneDisplay(customer.phone)}',
                              style: AppTheme.monoStyle(
                                fontSize: 11,
                                color: AppTokens.inkMuted,
                              ),
                            ),
                            if (customer.email != null &&
                                customer.email!.trim().isNotEmpty) ...[
                              const SizedBox(height: 2),
                              Text(
                                customer.email!,
                                style: const TextStyle(
                                  fontSize: 11,
                                  color: AppTokens.inkMuted,
                                ),
                              ),
                            ],
                          ],
                        ),
                      ),
                      const Icon(
                        Icons.chevron_right_rounded,
                        color: AppTokens.inkMuted,
                      ),
                    ],
                  ),
                ),
              ),
            ),
        ],
      ),
    );
  }
}
