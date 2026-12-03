import 'package:flutter/foundation.dart';

import '../../../core/errors/app_exception.dart';
import '../data/agent_repository.dart';
import '../domain/agent_entities.dart';

/// Controller managing live SSE agent stream steps, tokens, and REST fallback.
class AgentController extends ChangeNotifier {
  AgentController({
    required this._repository,
    this._onUnauthorized,
  });

  final AgentRepository _repository;
  final VoidCallback? _onUnauthorized;

  final List<ChatMessageItem> _messages = [];
  bool _sending = false;
  int _seq = 0;

  List<ChatMessageItem> get messages => List.unmodifiable(_messages);
  bool get sending => _sending;

  void clearChat() {
    if (_sending) return;
    _messages.clear();
    notifyListeners();
  }

  String _nextId(String prefix) {
    _seq += 1;
    return '$prefix-$_seq';
  }

  Future<void> sendInstruction(String rawInput) async {
    final instruction = rawInput.trim();
    if (instruction.isEmpty || _sending) return;

    final priorHistory = List<ChatMessageItem>.from(_messages);
    final userMsg = ChatMessageItem(
      id: _nextId('user'),
      role: ChatRole.user,
      content: instruction,
    );
    final assistantId = _nextId('assistant');
    final assistantPlaceholder = ChatMessageItem(
      id: assistantId,
      role: ChatRole.assistant,
      content: '',
      streaming: true,
      streamMode: AgentStreamMode.sse,
      steps: const [
        AgentStepLog(
          id: 'init-thinking',
          kind: 'status',
          label: 'Thinking...',
          status: StepLogStatus.running,
        ),
      ],
    );

    _messages.addAll([userMsg, assistantPlaceholder]);
    _sending = true;
    notifyListeners();

    var receivedAnyEvent = false;
    var finishedCleanly = false;
    var tokenBuffer = '';
    var steps = List<AgentStepLog>.from(assistantPlaceholder.steps);

    void updateAssistant(ChatMessageItem Function(ChatMessageItem) transform) {
      final idx = _messages.indexWhere((m) => m.id == assistantId);
      if (idx == -1) return;
      _messages[idx] = transform(_messages[idx]);
      notifyListeners();
    }

    try {
      await for (final event in _repository.streamTurn(
        instruction: instruction,
        history: priorHistory,
      )) {
        receivedAnyEvent = true;
        switch (event) {
          case AgentStatusEvent(:final stage, :final label):
            steps = steps
                .map(
                  (s) => s.kind == 'status' && s.status == StepLogStatus.running
                      ? s.copyWith(status: StepLogStatus.done)
                      : s,
                )
                .toList();
            if (stage == 'retrying') {
              steps = [
                AgentStepLog(
                  id: 'retry-$stage',
                  kind: 'status',
                  label: label,
                  status: StepLogStatus.running,
                ),
              ];
            } else if (!steps.any((s) => s.label == label)) {
              steps.add(
                AgentStepLog(
                  id: 'status-${steps.length}',
                  kind: 'status',
                  label: label,
                  status: StepLogStatus.running,
                ),
              );
            }
            updateAssistant((m) => m.copyWith(steps: List.of(steps)));

          case AgentToolStartEvent(
              :final tool,
              :final toolCallId,
              :final label,
            ):
            steps = steps
                .map(
                  (s) => s.kind == 'status' && s.status == StepLogStatus.running
                      ? s.copyWith(status: StepLogStatus.done)
                      : s,
                )
                .toList();
            steps.add(
              AgentStepLog(
                id: toolCallId.isEmpty ? 'tool-$tool-${steps.length}' : toolCallId,
                kind: 'tool',
                toolName: tool,
                label: label,
                status: StepLogStatus.running,
              ),
            );
            updateAssistant((m) => m.copyWith(steps: List.of(steps)));

          case AgentToolDoneEvent(
              :final tool,
              :final toolCallId,
              :final elapsedSeconds,
            ):
            steps = steps.map((s) {
              final matchesId = toolCallId.isNotEmpty && s.id == toolCallId;
              final matchesTool = s.toolName == tool && s.status == StepLogStatus.running;
              if (matchesId || matchesTool) {
                return s.copyWith(
                  label: tool,
                  status: StepLogStatus.done,
                  elapsedSeconds: elapsedSeconds,
                );
              }
              return s;
            }).toList();
            updateAssistant((m) => m.copyWith(steps: List.of(steps)));

          case AgentTokenEvent(:final content):
            tokenBuffer += content;
            updateAssistant((m) => m.copyWith(content: tokenBuffer));

          case AgentDoneEvent(
              :final reply,
              :final toolCount,
              :final elapsedSeconds,
            ):
            finishedCleanly = true;
            steps = steps
                .map(
                  (s) => s.status == StepLogStatus.running
                      ? s.copyWith(status: StepLogStatus.done)
                      : s,
                )
                .toList();
            final finalReply =
                tokenBuffer.trim().isNotEmpty ? tokenBuffer : reply;
            updateAssistant(
              (m) => m.copyWith(
                content: finalReply,
                steps: List.of(steps),
                toolCount: toolCount,
                elapsedSeconds: elapsedSeconds,
                streaming: false,
                streamMode: AgentStreamMode.sse,
              ),
            );

          case AgentErrorEvent(:final status, :final detail):
            finishedCleanly = true;
            if (status == 401) _onUnauthorized?.call();
            steps = steps
                .map(
                  (s) => s.status == StepLogStatus.running
                      ? s.copyWith(status: StepLogStatus.error)
                      : s,
                )
                .toList();
            updateAssistant(
              (m) => m.copyWith(
                content: detail,
                steps: List.of(steps),
                streaming: false,
                isError: true,
              ),
            );
        }
      }

      if (!finishedCleanly && tokenBuffer.trim().isNotEmpty) {
        updateAssistant((m) => m.copyWith(streaming: false));
      } else if (!finishedCleanly && !receivedAnyEvent) {
        await _runRestFallback(
          instruction: instruction,
          priorHistory: priorHistory,
          updateAssistant: updateAssistant,
        );
      }
    } on AppException catch (exc) {
      if (exc.isUnauthorized) {
        _onUnauthorized?.call();
        updateAssistant(
          (m) => m.copyWith(
            content: exc.message,
            streaming: false,
            isError: true,
          ),
        );
      } else if (!receivedAnyEvent && (exc.statusCode == 404 || exc.kind == AppErrorKind.network)) {
        await _runRestFallback(
          instruction: instruction,
          priorHistory: priorHistory,
          updateAssistant: updateAssistant,
        );
      } else {
        updateAssistant(
          (m) => m.copyWith(
            content: exc.message,
            streaming: false,
            isError: true,
            steps: steps
                .map(
                  (s) => s.status == StepLogStatus.running
                      ? s.copyWith(status: StepLogStatus.error)
                      : s,
                )
                .toList(),
          ),
        );
      }
    } catch (exc) {
      updateAssistant(
        (m) => m.copyWith(
          content: exc.toString(),
          streaming: false,
          isError: true,
        ),
      );
    } finally {
      _sending = false;
      notifyListeners();
    }
  }

  Future<void> _runRestFallback({
    required String instruction,
    required List<ChatMessageItem> priorHistory,
    required void Function(ChatMessageItem Function(ChatMessageItem)) updateAssistant,
  }) async {
    try {
      final reply = await _repository.sendTurnRest(
        instruction: instruction,
        history: priorHistory,
      );
      updateAssistant(
        (m) => m.copyWith(
          content: reply,
          streaming: false,
          streamMode: AgentStreamMode.rest,
          steps: const [
            AgentStepLog(
              id: 'rest-fallback',
              kind: 'status',
              label: 'Completed via REST fallback',
              status: StepLogStatus.done,
            ),
          ],
        ),
      );
    } on AppException catch (exc) {
      if (exc.isUnauthorized) _onUnauthorized?.call();
      updateAssistant(
        (m) => m.copyWith(
          content: exc.message,
          streaming: false,
          isError: true,
        ),
      );
    }
  }
}
