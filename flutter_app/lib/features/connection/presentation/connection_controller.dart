import 'package:flutter/foundation.dart';

import '../../../core/config/app_config.dart';
import '../../../core/errors/app_exception.dart';
import '../data/connection_repository.dart';
import '../domain/connection_entities.dart';

/// Controller managing boot health checks, stored baseUrl/API key, and 401 detection.
class ConnectionController extends ChangeNotifier {
  ConnectionController({required this._repository});

  final ConnectionRepository _repository;

  String _baseUrl = AppConfig.defaultBaseUrl;
  String _apiKey = '';
  bool _isBooting = true;
  bool _isChecking = false;
  bool _authRequired = false;
  RootServiceInfo? _rootInfo;
  HealthStatus? _healthStatus;
  String? _healthError;

  String get baseUrl => _baseUrl;
  String get apiKey => _apiKey;
  bool get hasApiKey => _apiKey.trim().isNotEmpty;
  bool get isBooting => _isBooting;
  bool get isChecking => _isChecking;
  bool get authRequired => _authRequired;
  RootServiceInfo? get rootInfo => _rootInfo;
  HealthStatus? get healthStatus => _healthStatus;
  String? get healthError => _healthError;
  bool get isHealthy => _healthStatus?.isHealthy == true && !_authRequired;

  Future<void> initialize() async {
    _isBooting = true;
    notifyListeners();
    final stored = await _repository.loadAndApplyStored();
    _baseUrl = stored.baseUrl;
    _apiKey = stored.apiKey;
    await refreshHealth();
    _isBooting = false;
    notifyListeners();
  }

  Future<bool> refreshHealth() async {
    _isChecking = true;
    _healthError = null;
    notifyListeners();
    try {
      final (root, health) = await _repository.checkHealth();
      _rootInfo = root;
      _healthStatus = health;
      if (root.apiKeyProtected && !hasApiKey) {
        _authRequired = true;
      }
      return true;
    } on AppException catch (exc) {
      _healthError = exc.message;
      return false;
    } finally {
      _isChecking = false;
      notifyListeners();
    }
  }

  Future<({bool ok, String message})> testCandidate({
    required String baseUrl,
    required String apiKey,
  }) async {
    _isChecking = true;
    notifyListeners();
    try {
      final (root, health) = await _repository.checkHealth(
        overrideBaseUrl: AppConfig.normalizeBaseUrl(baseUrl),
        overrideApiKey: apiKey.trim(),
      );
      if (root.apiKeyProtected && apiKey.trim().isEmpty) {
        return (
          ok: false,
          message: 'Backend enforces X-API-Key. Enter APP_API_KEY before saving.',
        );
      }
      final provider = health.llmProvider ?? 'llm';
      final model = health.llmModel ?? 'configured';
      return (
        ok: true,
        message: 'Healthy · $provider ($model) · WhatsApp ${health.whatsappConfigured ? "Ready" : "Off"}',
      );
    } on AppException catch (exc) {
      return (ok: false, message: exc.message);
    } finally {
      _isChecking = false;
      notifyListeners();
    }
  }

  Future<void> saveSettings({
    required String baseUrl,
    required String apiKey,
  }) async {
    await _repository.saveAndApply(baseUrl: baseUrl, apiKey: apiKey);
    _baseUrl = AppConfig.normalizeBaseUrl(baseUrl);
    _apiKey = apiKey.trim();
    _authRequired = false;
    await refreshHealth();
  }

  void markAuthRequired([String? detail]) {
    _authRequired = true;
    if (detail != null && detail.isNotEmpty) {
      _healthError = detail;
    }
    notifyListeners();
  }

  void clearAuthRequired() {
    if (!_authRequired) return;
    _authRequired = false;
    notifyListeners();
  }
}
