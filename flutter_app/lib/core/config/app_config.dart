/// Application-wide network endpoints and timeouts aligned with Render FastAPI.
class AppConfig {
  AppConfig._();

  static const String defaultBaseUrl =
      'https://ai-payment-reminder-agent.onrender.com';

  static const String androidEmulatorBaseUrl = 'http://10.0.2.2:8000';
  static const String localhostBaseUrl = 'http://127.0.0.1:8000';

  /// Render free-tier instances can take 30-50s to cold start.
  static const Duration requestTimeout = Duration(seconds: 45);
  static const Duration sseTimeout = Duration(seconds: 120);
  static const int maxAgentHistoryTurns = 6;

  static String normalizeBaseUrl(String rawUrl) {
    final trimmed = rawUrl.trim();
    if (trimmed.isEmpty) {
      return defaultBaseUrl;
    }
    return trimmed.replaceAll(RegExp(r'/+$'), '');
  }
}
