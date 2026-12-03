/// Domain models for SSE agent lifecycle events and multi-turn chat bubbles.
sealed class AgentStreamEvent {
  const AgentStreamEvent();

  factory AgentStreamEvent.fromJson(Map<String, dynamic> json) {
    final type = (json['type'] ?? '').toString();
    return switch (type) {
      'status' => AgentStatusEvent(
          stage: (json['stage'] ?? 'thinking').toString(),
          label: (json['label'] ?? 'Thinking...').toString(),
        ),
      'tool_start' => AgentToolStartEvent(
          tool: (json['tool'] ?? 'tool').toString(),
          toolCallId: (json['tool_call_id'] ?? '').toString(),
          label: (json['label'] ?? 'Running tool...').toString(),
        ),
      'tool_done' => AgentToolDoneEvent(
          tool: (json['tool'] ?? 'tool').toString(),
          toolCallId: (json['tool_call_id'] ?? '').toString(),
          elapsedSeconds: ((json['elapsed_seconds'] as num?) ?? 0).toDouble(),
        ),
      'token' => AgentTokenEvent(
          content: (json['content'] ?? '').toString(),
        ),
      'done' => AgentDoneEvent(
          reply: (json['reply'] ?? '').toString(),
          toolCount: ((json['tool_count'] as num?) ?? 0).toInt(),
          elapsedSeconds: ((json['elapsed_seconds'] as num?) ?? 0).toDouble(),
        ),
      'error' => AgentErrorEvent(
          status: (json['status'] as num?)?.toInt(),
          detail: (json['detail'] ?? 'Agent stream failed.').toString(),
        ),
      _ => AgentStatusEvent(stage: type, label: type),
    };
  }
}

class AgentStatusEvent extends AgentStreamEvent {
  const AgentStatusEvent({required this.stage, required this.label});
  final String stage;
  final String label;
}

class AgentToolStartEvent extends AgentStreamEvent {
  const AgentToolStartEvent({
    required this.tool,
    required this.toolCallId,
    required this.label,
  });
  final String tool;
  final String toolCallId;
  final String label;
}

class AgentToolDoneEvent extends AgentStreamEvent {
  const AgentToolDoneEvent({
    required this.tool,
    required this.toolCallId,
    required this.elapsedSeconds,
  });
  final String tool;
  final String toolCallId;
  final double elapsedSeconds;
}

class AgentTokenEvent extends AgentStreamEvent {
  const AgentTokenEvent({required this.content});
  final String content;
}

class AgentDoneEvent extends AgentStreamEvent {
  const AgentDoneEvent({
    required this.reply,
    required this.toolCount,
    required this.elapsedSeconds,
  });
  final String reply;
  final int toolCount;
  final double elapsedSeconds;
}

class AgentErrorEvent extends AgentStreamEvent {
  const AgentErrorEvent({required this.detail, this.status});
  final int? status;
  final String detail;
}

enum StepLogStatus { running, done, error }

class AgentStepLog {
  const AgentStepLog({
    required this.id,
    required this.kind,
    required this.label,
    required this.status,
    this.toolName,
    this.elapsedSeconds,
  });

  final String id;
  final String kind; // 'status' | 'tool'
  final String label;
  final StepLogStatus status;
  final String? toolName;
  final double? elapsedSeconds;

  AgentStepLog copyWith({
    String? label,
    StepLogStatus? status,
    double? elapsedSeconds,
  }) {
    return AgentStepLog(
      id: id,
      kind: kind,
      label: label ?? this.label,
      status: status ?? this.status,
      toolName: toolName,
      elapsedSeconds: elapsedSeconds ?? this.elapsedSeconds,
    );
  }
}

enum ChatRole { user, assistant }
enum AgentStreamMode { sse, rest }

class ChatMessageItem {
  const ChatMessageItem({
    required this.id,
    required this.role,
    required this.content,
    this.steps = const [],
    this.elapsedSeconds,
    this.toolCount,
    this.streaming = false,
    this.streamMode,
    this.isError = false,
  });

  final String id;
  final ChatRole role;
  final String content;
  final List<AgentStepLog> steps;
  final double? elapsedSeconds;
  final int? toolCount;
  final bool streaming;
  final AgentStreamMode? streamMode;
  final bool isError;

  ChatMessageItem copyWith({
    String? content,
    List<AgentStepLog>? steps,
    double? elapsedSeconds,
    int? toolCount,
    bool? streaming,
    AgentStreamMode? streamMode,
    bool? isError,
  }) {
    return ChatMessageItem(
      id: id,
      role: role,
      content: content ?? this.content,
      steps: steps ?? this.steps,
      elapsedSeconds: elapsedSeconds ?? this.elapsedSeconds,
      toolCount: toolCount ?? this.toolCount,
      streaming: streaming ?? this.streaming,
      streamMode: streamMode ?? this.streamMode,
      isError: isError ?? this.isError,
    );
  }
}
