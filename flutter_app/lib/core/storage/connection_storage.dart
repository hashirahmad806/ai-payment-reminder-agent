import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../config/app_config.dart';

/// Persisted non-sensitive base URL paired with secret API key.
class StoredConnection {
  const StoredConnection({
    required this.baseUrl,
    required this.apiKey,
  });

  final String baseUrl;
  final String apiKey;

  bool get hasApiKey => apiKey.trim().isNotEmpty;
}

/// Abstract storage contract so tests can swap in-memory implementations.
abstract class ConnectionStorage {
  Future<StoredConnection> load();
  Future<void> save({required String baseUrl, required String apiKey});
  Future<void> clearApiKey();
}

/// Production storage: OS Keychain / Keystore for X-API-Key, SharedPreferences for URL.
class DeviceConnectionStorage implements ConnectionStorage {
  DeviceConnectionStorage({
    FlutterSecureStorage? secureStorage,
    Future<SharedPreferences> Function()? preferencesLoader,
  })  : _secureStorage = secureStorage ?? const FlutterSecureStorage(),
        _preferencesLoader =
            preferencesLoader ?? SharedPreferences.getInstance;

  static const _apiKeyStorageKey = 'paypulse.api_key';
  static const _baseUrlPrefsKey = 'paypulse.api_base_url';

  final FlutterSecureStorage _secureStorage;
  final Future<SharedPreferences> Function() _preferencesLoader;

  @override
  Future<StoredConnection> load() async {
    final prefs = await _preferencesLoader();
    final savedUrl = prefs.getString(_baseUrlPrefsKey);
    String? savedKey;
    try {
      savedKey = await _secureStorage.read(key: _apiKeyStorageKey);
    } catch (_) {
      savedKey = '';
    }
    return StoredConnection(
      baseUrl: AppConfig.normalizeBaseUrl(savedUrl ?? AppConfig.defaultBaseUrl),
      apiKey: (savedKey ?? '').trim(),
    );
  }

  @override
  Future<void> save({required String baseUrl, required String apiKey}) async {
    final normalizedUrl = AppConfig.normalizeBaseUrl(baseUrl);
    final cleanedKey = apiKey.trim();
    final prefs = await _preferencesLoader();
    await prefs.setString(_baseUrlPrefsKey, normalizedUrl);
    if (cleanedKey.isEmpty) {
      await _secureStorage.delete(key: _apiKeyStorageKey);
    } else {
      await _secureStorage.write(key: _apiKeyStorageKey, value: cleanedKey);
    }
  }

  @override
  Future<void> clearApiKey() async {
    await _secureStorage.delete(key: _apiKeyStorageKey);
  }
}
