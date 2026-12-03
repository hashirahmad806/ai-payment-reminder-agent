import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';

import '../../core/theme/app_tokens.dart';
import '../../shared/widgets/status_badge.dart';
import '../agent_chat/presentation/agent_chat_screen.dart';
import '../agent_chat/presentation/agent_controller.dart';
import '../connection/presentation/connection_controller.dart';
import '../connection/presentation/connection_sheet.dart';
import '../connection/presentation/splash_screen.dart';
import '../customers/presentation/customers_controller.dart';
import '../customers/presentation/customers_screen.dart';
import '../due_queue/presentation/due_queue_controller.dart';
import '../due_queue/presentation/due_queue_screen.dart';
import '../overview/presentation/overview_controller.dart';
import '../overview/presentation/overview_screen.dart';
import '../reminders/presentation/dispatch_sheet.dart';
import '../reminders/presentation/reminders_controller.dart';
import '../reminders/presentation/reminders_screen.dart';

/// Root responsive 5-tab workspace coordinating all PayPulse feature screens.
class WorkspaceShell extends StatefulWidget {
  const WorkspaceShell({super.key});

  @override
  State<WorkspaceShell> createState() => _WorkspaceShellState();
}

class _WorkspaceShellState extends State<WorkspaceShell> {
  int _tabIndex = 0;
  String? _agentPrefill;
  bool _initialLoadTriggered = false;

  static const _titles = [
    'Overview',
    'Due Queue',
    'Reminders',
    'Customers',
    'AI Agent',
  ];

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    final conn = context.watch<ConnectionController>();
    if (!conn.isBooting && !_initialLoadTriggered) {
      _initialLoadTriggered = true;
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (mounted && !conn.authRequired) {
          _refreshAll(silent: true);
        }
      });
    }
  }

  Future<void> _refreshAll({bool silent = false}) async {
    final conn = context.read<ConnectionController>();
    final overview = context.read<OverviewController>();
    final dueQueue = context.read<DueQueueController>();
    final reminders = context.read<RemindersController>();
    final customers = context.read<CustomersController>();

    await conn.refreshHealth();
    if (conn.authRequired || !mounted) return;

    await Future.wait([
      overview.load(silent: silent),
      dueQueue.load(silent: silent),
      reminders.load(silent: silent),
      customers.load(silent: silent),
    ]);
  }

  void _showToast(String message) {
    if (!mounted) return;
    ScaffoldMessenger.of(context)
      ..hideCurrentSnackBar()
      ..showSnackBar(
        SnackBar(
          content: Text(message),
          behavior: SnackBarBehavior.floating,
          backgroundColor: AppTokens.ink,
          duration: const Duration(seconds: 4),
        ),
      );
  }

  void _openConnection() {
    ConnectionSheet.show(
      context,
      onSaved: () => _refreshAll(silent: false),
    );
  }

  @override
  Widget build(BuildContext context) {
    final conn = context.watch<ConnectionController>();
    if (conn.isBooting) {
      return const SplashScreen();
    }

    final remindersCtrl = context.watch<RemindersController>();
    final width = MediaQuery.of(context).size.width;
    final useRail = width >= 840;

    final healthLabel = conn.authRequired
        ? 'Auth 401'
        : (conn.isHealthy ? 'Healthy' : 'Offline');
    final healthStatus = conn.authRequired
        ? 'failed'
        : (conn.isHealthy ? 'healthy' : 'pending');

    final pages = [
      OverviewScreen(
        onRefreshAll: () => _refreshAll(silent: false),
        onCreateDraftsTap: () => setState(() => _tabIndex = 1),
        onOpenDueQueue: () => setState(() => _tabIndex = 1),
        onQuickDryRunTap: () => DispatchSheet.show(
          context,
          targetReminder: null,
          approvedCount: remindersCtrl.approvedCount,
          onCompleted: (summary) async {
            await _refreshAll(silent: true);
            _showToast(
              summary.dryRun
                  ? 'Dry-run preview completed (${summary.total} item(s)).'
                  : 'Dispatched ${summary.sent} sent, ${summary.failed} failed.',
            );
          },
        ),
        onOpenConnection: _openConnection,
      ),
      DueQueueScreen(
        onDraftsCreated: (newCount, skippedCount) async {
          await _refreshAll(silent: true);
          _showToast(
            'Created $newCount draft(s), skipped $skippedCount duplicate(s).',
          );
          if (newCount > 0 && mounted) {
            setState(() => _tabIndex = 2);
          }
        },
      ),
      RemindersScreen(
        onWorkspaceMutated: (msg) async {
          await _refreshAll(silent: true);
          _showToast(msg);
        },
      ),
      CustomersScreen(
        onAskAgentForCustomer: (name) {
          setState(() {
            _agentPrefill = 'Show details and payments for $name';
            _tabIndex = 4;
          });
          context.read<AgentController>().sendInstruction(
                'Show details and payments for $name',
              );
        },
      ),
      AgentChatScreen(prefillPrompt: _agentPrefill),
    ];

    const destinations = [
      NavigationDestination(
        icon: Icon(Icons.dashboard_outlined),
        selectedIcon: Icon(Icons.dashboard_rounded),
        label: 'Overview',
      ),
      NavigationDestination(
        icon: Icon(Icons.schedule_outlined),
        selectedIcon: Icon(Icons.schedule_rounded),
        label: 'Due',
      ),
      NavigationDestination(
        icon: Icon(Icons.send_outlined),
        selectedIcon: Icon(Icons.send_rounded),
        label: 'Reminders',
      ),
      NavigationDestination(
        icon: Icon(Icons.people_outline_rounded),
        selectedIcon: Icon(Icons.people_rounded),
        label: 'Customers',
      ),
      NavigationDestination(
        icon: Icon(Icons.smart_toy_outlined),
        selectedIcon: Icon(Icons.smart_toy_rounded),
        label: 'Agent',
      ),
    ];

    final bodyContent = IndexedStack(
      index: _tabIndex,
      children: pages,
    );

    return Scaffold(
      appBar: AppBar(
        toolbarHeight: 62,
        titleSpacing: 16,
        title: Row(
          children: [
            Container(
              width: 34,
              height: 34,
              decoration: BoxDecoration(
                color: AppTokens.primary,
                borderRadius: BorderRadius.circular(9),
              ),
              child: const Icon(
                Icons.verified_user_rounded,
                color: Colors.white,
                size: 18,
              ),
            ),
            const SizedBox(width: 10),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                mainAxisSize: MainAxisSize.min,
                children: [
                  Text(
                    _titles[_tabIndex],
                    style: const TextStyle(
                      fontSize: 17,
                      fontWeight: FontWeight.w700,
                      color: AppTokens.ink,
                    ),
                  ),
                  const Text(
                    'PayPulse WhatsApp Console',
                    style: TextStyle(
                      fontSize: 11,
                      color: AppTokens.inkMuted,
                    ),
                  ),
                ],
              ),
            ),
          ],
        ),
        actions: [
          GestureDetector(
            onTap: _openConnection,
            child: StatusBadge(status: healthStatus, labelOverride: healthLabel),
          ),
          const SizedBox(width: 6),
          IconButton(
            tooltip: 'Connection Settings',
            onPressed: _openConnection,
            icon: const Icon(Icons.tune_rounded),
          ),
          const SizedBox(width: 6),
        ],
        bottom: const PreferredSize(
          preferredSize: Size.fromHeight(1),
          child: Divider(height: 1),
        ),
      ),
      body: useRail
          ? Row(
              children: [
                NavigationRail(
                  selectedIndex: _tabIndex,
                  onDestinationSelected: (idx) => setState(() => _tabIndex = idx),
                  labelType: NavigationRailLabelType.all,
                  backgroundColor: AppTokens.surface,
                  indicatorColor: AppTokens.primarySoft,
                  destinations: destinations
                      .map(
                        (d) => NavigationRailDestination(
                          icon: d.icon,
                          selectedIcon: d.selectedIcon,
                          label: Text(d.label),
                        ),
                      )
                      .toList(growable: false),
                ),
                const VerticalDivider(width: 1),
                Expanded(child: bodyContent),
              ],
            )
          : bodyContent,
      bottomNavigationBar: useRail
          ? null
          : DecoratedBox(
              decoration: const BoxDecoration(
                border: Border(top: BorderSide(color: AppTokens.border)),
              ),
              child: NavigationBar(
                selectedIndex: _tabIndex,
                onDestinationSelected: (idx) => setState(() => _tabIndex = idx),
                destinations: destinations,
              ),
            ),
    );
  }
}
