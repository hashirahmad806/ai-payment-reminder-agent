import '../../../core/network/api_client.dart';
import '../../../core/storage/connection_storage.dart';
import '../domain/connection_entities.dart';

/// Repository managing saved connection config and GET / & GET /health checks.
class ConnectionRepository {
  ConnectionRepository({
    required this._apiClient,
    required this._storage,
  });

  final PayPulseApiClient _apiClient;
  final ConnectionStorage _storage;

  Future<StoredConnection> loadAndApplyStored() async {
    final stored = await _storage.load();
    _apiClient.configure(baseUrl: stored.baseUrl, apiKey: stored.apiKey);
    return stored;
  }

  Future<void> saveAndApply({
    required String baseUrl,
    required String apiKey,
  }) async {
    await _storage.save(baseUrl: baseUrl, apiKey: apiKey);
    final updated = await _storage.load();
    _apiClient.configure(baseUrl: updated.baseUrl, apiKey: updated.apiKey);
  }

  Future<(RootServiceInfo, HealthStatus)> checkHealth({
    String? overrideBaseUrl,
    String? overrideApiKey,
  }) async {
    final prevUrl = _apiClient.baseUrl;
    final prevKey = _apiClient.apiKey;
    if (overrideBaseUrl != null || overrideApiKey != null) {
      _apiClient.configure(
        baseUrl: overrideBaseUrl ?? prevUrl,
        apiKey: overrideApiKey ?? prevKey,
      );
    }

    try {
      final results = await Future.wait([
        _apiClient.getJson('/'),
        _apiClient.getJson('/health'),
      ]);
      return (
        RootServiceInfo.fromJson(results[0]),
        HealthStatus.fromJson(results[1]),
      );
    } finally {
      if (overrideBaseUrl != null || overrideApiKey != null) {
        _apiClient.configure(baseUrl: prevUrl, apiKey: prevKey);
      }
    }
  }
}
