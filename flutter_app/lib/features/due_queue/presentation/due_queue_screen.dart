import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';

import '../../../core/theme/app_theme.dart';
import '../../../core/theme/app_tokens.dart';
import '../../../core/utils/formatters.dart';
import '../../../shared/widgets/paypulse_card.dart';
import '../../../shared/widgets/primary_button.dart';
import '../../../shared/widgets/state_views.dart';
import '../../../shared/widgets/status_badge.dart';
import 'due_queue_controller.dart';

/// S05 Due Queue Screen: classify overdue, due_today, and upcoming invoices.
class DueQueueScreen extends StatelessWidget {
  const DueQueueScreen({
    super.key,
    required this.onDraftsCreated,
  });

  final Future<void> Function(int newCount, int skippedCount) onDraftsCreated;

  static const _filters = [
    ('all', 'All'),
    ('overdue', 'Overdue'),
    ('due_today', 'Due Today'),
    ('upcoming', 'Upcoming'),
  ];

  @override
  Widget build(BuildContext context) {
    final controller = context.watch<DueQueueController>();

    return RefreshIndicator(
      color: AppTokens.primary,
      onRefresh: () => controller.load(),
      child: ListView(
        padding: const EdgeInsets.all(AppTokens.space16),
        children: [
          SingleChildScrollView(
            scrollDirection: Axis.horizontal,
            child: Row(
              children: _filters.map((entry) {
                final (key, label) = entry;
                final active = controller.filter == key;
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
                    onSelected: (_) => controller.setFilter(key),
                  ),
                );
              }).toList(growable: false),
            ),
          ),
          const SizedBox(height: AppTokens.space12),

          PayPulseCard(
            padding: const EdgeInsets.all(14),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            'Upcoming Window: ${controller.upcomingDays} Days',
                            style: const TextStyle(
                              fontSize: 13,
                              fontWeight: FontWeight.w700,
                              color: AppTokens.ink,
                            ),
                          ),
                          const SizedBox(height: 2),
                          const Text(
                            'Duplicate-safe reminder draft creation',
                            style: TextStyle(
                              fontSize: 11,
                              color: AppTokens.inkMuted,
                            ),
                          ),
                        ],
                      ),
                    ),
                    IconButton(
                      tooltip: 'Decrease days',
                      onPressed: controller.upcomingDays > 0
                          ? () => controller.setUpcomingDays(
                                controller.upcomingDays - 1,
                              )
                          : null,
                      icon: const Icon(Icons.remove_circle_outline_rounded),
                    ),
                    IconButton(
                      tooltip: 'Increase days',
                      onPressed: controller.upcomingDays < 90
                          ? () => controller.setUpcomingDays(
                                controller.upcomingDays + 1,
                              )
                          : null,
                      icon: const Icon(Icons.add_circle_outline_rounded),
                    ),
                  ],
                ),
                const SizedBox(height: 10),
                PayPulseButton(
                  label: 'Generate Pending Drafts',
                  compact: true,
                  icon: Icons.auto_awesome_motion_outlined,
                  loading: controller.creatingDrafts,
                  onPressed: () async {
                    final result = await controller.generateDrafts();
                    if (result != null) {
                      await onDraftsCreated(
                        result.newReminders,
                        result.skippedDuplicates,
                      );
                    }
                  },
                ),
              ],
            ),
          ),
          const SizedBox(height: AppTokens.space12),

          if (controller.loading && controller.items.isEmpty)
            const SkeletonCardList(itemCount: 3)
          else if (controller.error != null && controller.items.isEmpty)
            ErrorRecoveryCard(
              title: 'Failed to Load Due Queue',
              message: controller.error!,
              onRetry: () => controller.load(),
            )
          else if (controller.items.isEmpty)
            const EmptyStateCard(
              icon: Icons.event_available_rounded,
              title: 'No Matching Unpaid Invoices',
              message:
                  'Try switching filter chips above or expanding the upcoming days window.',
            )
          else
            ...controller.items.map(
              (item) => Padding(
                padding: const EdgeInsets.only(bottom: 10),
                child: PayPulseCard(
                  padding: const EdgeInsets.all(14),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        children: [
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  item.customerName,
                                  style: const TextStyle(
                                    fontSize: 14,
                                    fontWeight: FontWeight.w700,
                                    color: AppTokens.ink,
                                  ),
                                ),
                                const SizedBox(height: 2),
                                Text(
                                  '${item.invoiceNumber} · Due ${AppFormatters.formatDateLabel(item.dueDate)}',
                                  style: AppTheme.monoStyle(
                                    fontSize: 11,
                                    color: AppTokens.inkMuted,
                                  ),
                                ),
                              ],
                            ),
                          ),
                          StatusBadge(status: item.reminderType),
                        ],
                      ),
                      const Divider(height: 18),
                      Row(
                        mainAxisAlignment: MainAxisAlignment.spaceBetween,
                        children: [
                          Text(
                            AppFormatters.formatPhoneDisplay(item.phone),
                            style: AppTheme.monoStyle(
                              fontSize: 11,
                              color: AppTokens.inkSecondary,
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
