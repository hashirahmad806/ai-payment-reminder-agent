import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';

import 'core/network/api_client.dart';
import 'core/storage/connection_storage.dart';
import 'core/theme/app_theme.dart';
import 'features/agent_chat/data/agent_repository.dart';
import 'features/agent_chat/presentation/agent_controller.dart';
import 'features/connection/data/connection_repository.dart';
import 'features/connection/presentation/connection_controller.dart';
import 'features/customers/data/customers_repository.dart';
import 'features/customers/presentation/customers_controller.dart';
import 'features/due_queue/data/due_queue_repository.dart';
import 'features/due_queue/presentation/due_queue_controller.dart';
import 'features/overview/data/overview_repository.dart';
import 'features/overview/presentation/overview_controller.dart';
import 'features/reminders/data/reminders_repository.dart';
import 'features/reminders/presentation/reminders_controller.dart';
import 'features/workspace/workspace_shell.dart';

/// Root PayPulse application widget wired with Feature-Based Clean Architecture dependencies.
class PayPulseApp extends StatefulWidget {
  const PayPulseApp({
    super.key,
    this.apiClient,
    this.connectionStorage,
    this.allowGoogleFonts = true,
  });

  final PayPulseApiClient? apiClient;
  final ConnectionStorage? connectionStorage;
  final bool allowGoogleFonts;

  @override
  State<PayPulseApp> createState() => _PayPulseAppState();
}

class _PayPulseAppState extends State<PayPulseApp> {
  late final PayPulseApiClient _apiClient;
  late final ConnectionStorage _storage;
  late final ConnectionController _connectionController;

  @override
  void initState() {
    super.initState();
    AppTheme.allowRuntimeFontFetch = widget.allowGoogleFonts;
    _apiClient = widget.apiClient ?? PayPulseApiClient();
    _storage = widget.connectionStorage ?? DeviceConnectionStorage();
    _connectionController = ConnectionController(
      repository: ConnectionRepository(
        apiClient: _apiClient,
        storage: _storage,
      ),
    )..initialize();
  }

  @override
  Widget build(BuildContext context) {
    return MultiProvider(
      providers: [
        ChangeNotifierProvider<ConnectionController>.value(
          value: _connectionController,
        ),
        ChangeNotifierProvider<OverviewController>(
          create: (_) => OverviewController(
            repository: OverviewRepository(apiClient: _apiClient),
            onUnauthorized: () => _connectionController.markAuthRequired(),
          ),
        ),
        ChangeNotifierProvider<DueQueueController>(
          create: (_) => DueQueueController(
            repository: DueQueueRepository(apiClient: _apiClient),
            onUnauthorized: () => _connectionController.markAuthRequired(),
          ),
        ),
        ChangeNotifierProvider<RemindersController>(
          create: (_) => RemindersController(
            repository: RemindersRepository(apiClient: _apiClient),
            onUnauthorized: () => _connectionController.markAuthRequired(),
          ),
        ),
        ChangeNotifierProvider<CustomersController>(
          create: (_) => CustomersController(
            repository: CustomersRepository(apiClient: _apiClient),
            onUnauthorized: () => _connectionController.markAuthRequired(),
          ),
        ),
        ChangeNotifierProvider<AgentController>(
          create: (_) => AgentController(
            repository: AgentRepository(apiClient: _apiClient),
            onUnauthorized: () => _connectionController.markAuthRequired(),
          ),
        ),
      ],
      child: MaterialApp(
        title: 'PayPulse',
        debugShowCheckedModeBanner: false,
        theme: AppTheme.light(allowGoogleFonts: widget.allowGoogleFonts),
        home: const WorkspaceShell(),
      ),
    );
  }
}
