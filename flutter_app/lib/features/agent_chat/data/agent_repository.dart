import '../../../core/config/app_config.dart';
import '../../../core/network/api_client.dart';
import '../domain/agent_entities.dart';

/// Repository handling SSE streaming and REST fallback for LangChain agent turns.
class AgentRepository {
  AgentRepository({required this._apiClient});

  final PayPulseApiClient _apiClient;

  /// Compact history safely within Groq token-per-minute limits.
  List<Map<String, String>> compactHistory(List<ChatMessageItem> turns) {
    final valid = turns
        .where((m) => !m.streaming && !m.isError && m.content.trim().isNotEmpty)
        .map(
          (m) => {
            'role': m.role == ChatRole.user ? 'user' : 'assistant',
            'content': m.content.length > 900
                ? '${m.content.substring(0, 900)}...'
                : m.content,
          },
        )
        .toList(growable: false);

    if (valid.length <= AppConfig.maxAgentHistoryTurns) {
      return valid;
    }
    return valid.sublist(valid.length - AppConfig.maxAgentHistoryTurns);
  }

  Stream<AgentStreamEvent> streamTurn({
    required String instruction,
    required List<ChatMessageItem> history,
  }) {
    return _apiClient
        .postSseJsonStream(
          '/agent/chat/stream',
          body: {
            'instruction': instruction,
            'history': compactHistory(history),
          },
        )
        .map(AgentStreamEvent.fromJson);
  }

  Future<String> sendTurnRest({
    required String instruction,
    required List<ChatMessageItem> history,
  }) async {
    final data = await _apiClient.postJson(
      '/agent/chat',
      body: {
        'instruction': instruction,
        'history': compactHistory(history),
      },
      timeout: AppConfig.sseTimeout,
    );
    return (data['reply'] ?? '').toString();
  }
}
