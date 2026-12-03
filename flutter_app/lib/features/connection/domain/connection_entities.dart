/// Domain entities for FastAPI connection and health readiness.
class HealthStatus {
  const HealthStatus({
    required this.status,
    required this.database,
    required this.llmConfigured,
    required this.llmProvider,
    required this.llmModel,
    required this.whatsappConfigured,
  });

  final String status;
  final String database;
  final bool llmConfigured;
  final String? llmProvider;
  final String? llmModel;
  final bool whatsappConfigured;

  bool get isHealthy => status.toLowerCase() == 'healthy' && database.toLowerCase() == 'ok';

  factory HealthStatus.fromJson(Map<String, dynamic> json) {
    return HealthStatus(
      status: (json['status'] ?? '').toString(),
      database: (json['database'] ?? '').toString(),
      llmConfigured: json['llm_configured'] == true,
      llmProvider: json['llm_provider']?.toString(),
      llmModel: json['llm_model']?.toString(),
      whatsappConfigured: json['whatsapp_configured'] == true,
    );
  }
}

class RootServiceInfo {
  const RootServiceInfo({
    required this.service,
    required this.status,
    required this.apiKeyProtected,
    required this.llmConfigured,
    required this.llmProvider,
    required this.llmModel,
    required this.whatsappConfigured,
  });

  final String service;
  final String status;
  final bool apiKeyProtected;
  final bool llmConfigured;
  final String? llmProvider;
  final String? llmModel;
  final bool whatsappConfigured;

  factory RootServiceInfo.fromJson(Map<String, dynamic> json) {
    return RootServiceInfo(
      service: (json['service'] ?? 'PayPulse API').toString(),
      status: (json['status'] ?? '').toString(),
      apiKeyProtected: json['api_key_protected'] == true,
      llmConfigured: json['llm_configured'] == true,
      llmProvider: json['llm_provider']?.toString(),
      llmModel: json['llm_model']?.toString(),
      whatsappConfigured: json['whatsapp_configured'] == true,
    );
  }
}
