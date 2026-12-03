import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';

import '../../../core/config/app_config.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/theme/app_tokens.dart';
import '../../../shared/widgets/primary_button.dart';
import '../../../shared/widgets/state_views.dart';
import 'connection_controller.dart';

/// S02 Connection & X-API-Key Modal Sheet.
class ConnectionSheet extends StatefulWidget {
  const ConnectionSheet({super.key, this.onSaved});

  final Future<void> Function()? onSaved;

  static Future<void> show(
    BuildContext context, {
    Future<void> Function()? onSaved,
  }) {
    return showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      builder: (_) => ConnectionSheet(onSaved: onSaved),
    );
  }

  @override
  State<ConnectionSheet> createState() => _ConnectionSheetState();
}

class _ConnectionSheetState extends State<ConnectionSheet> {
  late final TextEditingController _urlController;
  late final TextEditingController _keyController;
  bool _obscureKey = true;
  bool _testing = false;
  bool _saving = false;
  ({bool ok, String message})? _testResult;

  @override
  void initState() {
    super.initState();
    final conn = context.read<ConnectionController>();
    _urlController = TextEditingController(text: conn.baseUrl);
    _keyController = TextEditingController(text: conn.apiKey);
  }

  @override
  void dispose() {
    _urlController.dispose();
    _keyController.dispose();
    super.dispose();
  }

  Future<void> _runTest() async {
    setState(() {
      _testing = true;
      _testResult = null;
    });
    final res = await context.read<ConnectionController>().testCandidate(
          baseUrl: _urlController.text,
          apiKey: _keyController.text,
        );
    if (!mounted) return;
    setState(() {
      _testing = false;
      _testResult = res;
    });
  }

  Future<void> _save() async {
    setState(() => _saving = true);
    await context.read<ConnectionController>().saveSettings(
          baseUrl: _urlController.text,
          apiKey: _keyController.text,
        );
    if (widget.onSaved != null) {
      await widget.onSaved!();
    }
    if (!mounted) return;
    setState(() => _saving = false);
    Navigator.of(context).pop();
  }

  @override
  Widget build(BuildContext context) {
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
                const Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        'Backend Connection & Key',
                        style: TextStyle(
                          fontSize: 17,
                          fontWeight: FontWeight.w700,
                          color: AppTokens.ink,
                        ),
                      ),
                      SizedBox(height: 2),
                      Text(
                        'X-API-Key is encrypted in device secure storage.',
                        style: TextStyle(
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
            const SizedBox(height: AppTokens.space16),
            const Text(
              'API Base URL',
              style: TextStyle(
                fontSize: 12,
                fontWeight: FontWeight.w600,
                color: AppTokens.inkSecondary,
              ),
            ),
            const SizedBox(height: 6),
            TextField(
              controller: _urlController,
              style: AppTheme.monoStyle(fontSize: 12),
              keyboardType: TextInputType.url,
              decoration: const InputDecoration(
                hintText: AppConfig.defaultBaseUrl,
              ),
            ),
            const SizedBox(height: 8),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                ActionChip(
                  label: const Text('Render Production'),
                  onPressed: () => setState(() {
                    _urlController.text = AppConfig.defaultBaseUrl;
                  }),
                ),
                ActionChip(
                  label: const Text('Android Emulator'),
                  onPressed: () => setState(() {
                    _urlController.text = AppConfig.androidEmulatorBaseUrl;
                  }),
                ),
                ActionChip(
                  label: const Text('Localhost'),
                  onPressed: () => setState(() {
                    _urlController.text = AppConfig.localhostBaseUrl;
                  }),
                ),
              ],
            ),
            const SizedBox(height: AppTokens.space16),
            const Text(
              'X-API-Key (APP_API_KEY)',
              style: TextStyle(
                fontSize: 12,
                fontWeight: FontWeight.w600,
                color: AppTokens.inkSecondary,
              ),
            ),
            const SizedBox(height: 6),
            TextField(
              controller: _keyController,
              obscureText: _obscureKey,
              style: AppTheme.monoStyle(fontSize: 12),
              decoration: InputDecoration(
                hintText: 'Paste APP_API_KEY if required by Render',
                suffixIcon: IconButton(
                  onPressed: () => setState(() => _obscureKey = !_obscureKey),
                  icon: Icon(
                    _obscureKey
                        ? Icons.visibility_outlined
                        : Icons.visibility_off_outlined,
                    size: 18,
                  ),
                ),
              ),
            ),
            if (_testResult != null) ...[
              const SizedBox(height: AppTokens.space12),
              Container(
                padding: const EdgeInsets.all(12),
                decoration: BoxDecoration(
                  color: _testResult!.ok
                      ? AppTokens.primarySoft
                      : AppTokens.dangerSoft,
                  borderRadius: BorderRadius.circular(AppTokens.radiusMd),
                  border: Border.all(
                    color: _testResult!.ok
                        ? AppTokens.primaryBorder
                        : AppTokens.dangerBorder,
                  ),
                ),
                child: Row(
                  children: [
                    Icon(
                      _testResult!.ok
                          ? Icons.check_circle_rounded
                          : Icons.error_outline_rounded,
                      size: 18,
                      color: _testResult!.ok
                          ? AppTokens.primaryInk
                          : AppTokens.dangerInk,
                    ),
                    const SizedBox(width: 8),
                    Expanded(
                      child: Text(
                        _testResult!.message,
                        style: TextStyle(
                          fontSize: 12,
                          fontWeight: FontWeight.w600,
                          color: _testResult!.ok
                              ? AppTokens.primaryInk
                              : AppTokens.dangerInk,
                        ),
                      ),
                    ),
                  ],
                ),
              ),
            ],
            const SizedBox(height: AppTokens.space16),
            Row(
              children: [
                Expanded(
                  child: PayPulseButton(
                    label: 'Test /health',
                    variant: AppButtonVariant.secondary,
                    loading: _testing,
                    onPressed: _saving ? null : _runTest,
                  ),
                ),
                const SizedBox(width: 10),
                Expanded(
                  flex: 2,
                  child: PayPulseButton(
                    label: 'Save & Connect',
                    loading: _saving,
                    onPressed: _testing ? null : _save,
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
