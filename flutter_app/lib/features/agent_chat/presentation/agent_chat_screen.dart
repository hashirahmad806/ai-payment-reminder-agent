import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';

import '../../../core/theme/app_theme.dart';
import '../../../core/theme/app_tokens.dart';
import '../domain/agent_entities.dart';
import 'agent_controller.dart';
import 'markdown_table_view.dart';

/// S12 AI Payment Assistant screen with live SSE execution timeline and Markdown tables.
class AgentChatScreen extends StatefulWidget {
  const AgentChatScreen({super.key, this.prefillPrompt});

  final String? prefillPrompt;

  @override
  State<AgentChatScreen> createState() => _AgentChatScreenState();
}

class _AgentChatScreenState extends State<AgentChatScreen> {
  final TextEditingController _inputController = TextEditingController();
  final ScrollController _scrollController = ScrollController();

  static const _starterPrompts = [
    'Show overdue payments',
    'Create pending drafts',
    'Show all reminders',
    'Summary report',
  ];

  @override
  void didUpdateWidget(covariant AgentChatScreen oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (widget.prefillPrompt != null &&
        widget.prefillPrompt != oldWidget.prefillPrompt &&
        widget.prefillPrompt!.trim().isNotEmpty) {
      _inputController.text = widget.prefillPrompt!;
    }
  }

  @override
  void dispose() {
    _inputController.dispose();
    _scrollController.dispose();
    super.dispose();
  }

  Future<void> _send([String? overrideText]) async {
    final text = (overrideText ?? _inputController.text).trim();
    if (text.isEmpty) return;
    if (overrideText == null) {
      _inputController.clear();
    }
    await context.read<AgentController>().sendInstruction(text);
    if (mounted && _scrollController.hasClients) {
      _scrollController.animateTo(
        _scrollController.position.maxScrollExtent,
        duration: const Duration(milliseconds: 220),
        curve: Curves.easeOut,
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    final controller = context.watch<AgentController>();
    final messages = controller.messages;

    return Column(
      children: [
        Container(
          color: AppTokens.surface,
          padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
          child: Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              const Expanded(
                child: Text(
                  'Real-time SSE execution & data tables',
                  style: TextStyle(fontSize: 11, color: AppTokens.inkMuted),
                ),
              ),
              if (messages.isNotEmpty)
                TextButton(
                  onPressed: controller.sending ? null : controller.clearChat,
                  child: const Text(
                    'Clear Chat',
                    style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600),
                  ),
                ),
            ],
          ),
        ),
        const Divider(height: 1),

        Expanded(
          child: messages.isEmpty
              ? Center(
                  child: SingleChildScrollView(
                    padding: const EdgeInsets.all(AppTokens.space24),
                    child: Column(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Container(
                          width: 52,
                          height: 52,
                          decoration: BoxDecoration(
                            color: AppTokens.primarySoft,
                            borderRadius: BorderRadius.circular(14),
                          ),
                          child: const Icon(
                            Icons.smart_toy_outlined,
                            color: AppTokens.primary,
                            size: 26,
                          ),
                        ),
                        const SizedBox(height: 12),
                        const Text(
                          'Ask PayPulse AI Assistant',
                          style: TextStyle(
                            fontSize: 16,
                            fontWeight: FontWeight.w700,
                            color: AppTokens.ink,
                          ),
                        ),
                        const SizedBox(height: 6),
                        const Text(
                          'Inspect overdue accounts, look up customer ledgers, generate drafts, or approve specific reminders safely.',
                          textAlign: TextAlign.center,
                          style: TextStyle(
                            fontSize: 12,
                            color: AppTokens.inkMuted,
                            height: 1.45,
                          ),
                        ),
                      ],
                    ),
                  ),
                )
              : ListView.separated(
                  controller: _scrollController,
                  padding: const EdgeInsets.all(AppTokens.space16),
                  itemCount: messages.length,
                  separatorBuilder: (_, _) => const SizedBox(height: 12),
                  itemBuilder: (_, index) {
                    final msg = messages[index];
                    if (msg.role == ChatRole.user) {
                      return Align(
                        alignment: Alignment.centerRight,
                        child: Container(
                          constraints: BoxConstraints(
                            maxWidth: MediaQuery.of(context).size.width * 0.80,
                          ),
                          padding: const EdgeInsets.symmetric(
                            horizontal: 14,
                            vertical: 10,
                          ),
                          decoration: const BoxDecoration(
                            color: AppTokens.ink,
                            borderRadius: BorderRadius.only(
                              topLeft: Radius.circular(14),
                              topRight: Radius.circular(14),
                              bottomLeft: Radius.circular(14),
                              bottomRight: Radius.circular(4),
                            ),
                          ),
                          child: Text(
                            msg.content,
                            style: const TextStyle(
                              fontSize: 13,
                              color: Colors.white,
                              height: 1.4,
                            ),
                          ),
                        ),
                      );
                    }
                    return _AssistantBubble(message: msg);
                  },
                ),
        ),

        Container(
          color: AppTokens.surface,
          padding: const EdgeInsets.fromLTRB(12, 8, 12, 10),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              SizedBox(
                height: 32,
                child: ListView.separated(
                  scrollDirection: Axis.horizontal,
                  itemCount: _starterPrompts.length,
                  separatorBuilder: (_, _) => const SizedBox(width: 6),
                  itemBuilder: (_, idx) {
                    final prompt = _starterPrompts[idx];
                    return ActionChip(
                      label: Text(
                        prompt,
                        style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w600),
                      ),
                      backgroundColor: AppTokens.surfaceSubtle,
                      side: const BorderSide(color: AppTokens.border),
                      onPressed: controller.sending ? null : () => _send(prompt),
                    );
                  },
                ),
              ),
              const SizedBox(height: 8),
              Row(
                children: [
                  Expanded(
                    child: TextField(
                      controller: _inputController,
                      enabled: !controller.sending,
                      textInputAction: TextInputAction.send,
                      onSubmitted: (_) => _send(),
                      decoration: const InputDecoration(
                        hintText: 'Ask about Awais, overdue list, or approve #13...',
                      ),
                    ),
                  ),
                  const SizedBox(width: 8),
                  SizedBox(
                    width: 48,
                    height: 48,
                    child: FilledButton(
                      onPressed: controller.sending ? null : () => _send(),
                      style: FilledButton.styleFrom(
                        backgroundColor: AppTokens.primary,
                        padding: EdgeInsets.zero,
                        shape: RoundedRectangleBorder(
                          borderRadius: BorderRadius.circular(10),
                        ),
                      ),
                      child: controller.sending
                          ? const SizedBox(
                              width: 18,
                              height: 18,
                              child: CircularProgressIndicator(
                                strokeWidth: 2,
                                color: Colors.white,
                              ),
                            )
                          : const Icon(Icons.send_rounded, size: 19),
                    ),
                  ),
                ],
              ),
            ],
          ),
        ),
      ],
    );
  }
}

class _AssistantBubble extends StatefulWidget {
  const _AssistantBubble({required this.message});

  final ChatMessageItem message;

  @override
  State<_AssistantBubble> createState() => _AssistantBubbleState();
}

class _AssistantBubbleState extends State<_AssistantBubble> {
  bool _expanded = false;

  @override
  Widget build(BuildContext context) {
    final msg = widget.message;
    final showSteps = msg.streaming || _expanded;
    final toolCount =
        msg.toolCount ?? msg.steps.where((s) => s.kind == 'tool').length;
    final modeLabel =
        msg.streamMode == AgentStreamMode.rest ? 'REST fallback' : 'Live stream';
    final headerText = msg.streaming
        ? (msg.steps.isNotEmpty ? msg.steps.last.label : 'Working...')
        : 'Completed${msg.elapsedSeconds != null ? ' in ${msg.elapsedSeconds}s' : ''} · $toolCount tool${toolCount == 1 ? '' : 's'} · $modeLabel';

    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: msg.isError ? AppTokens.dangerSoft : AppTokens.surface,
        borderRadius: const BorderRadius.only(
          topLeft: Radius.circular(14),
          topRight: Radius.circular(14),
          bottomLeft: Radius.circular(4),
          bottomRight: Radius.circular(14),
        ),
        border: Border.all(
          color: msg.isError ? AppTokens.dangerBorder : AppTokens.border,
        ),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          if (msg.steps.isNotEmpty) ...[
            InkWell(
              onTap: () => setState(() => _expanded = !_expanded),
              borderRadius: BorderRadius.circular(8),
              child: Container(
                padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
                decoration: BoxDecoration(
                  color: AppTokens.surfaceSubtle,
                  borderRadius: BorderRadius.circular(8),
                  border: Border.all(color: AppTokens.border),
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        Icon(
                          msg.streaming
                              ? Icons.sync_rounded
                              : Icons.check_circle_outline_rounded,
                          size: 14,
                          color: AppTokens.primaryInk,
                        ),
                        const SizedBox(width: 6),
                        Expanded(
                          child: Text(
                            headerText,
                            style: AppTheme.monoStyle(
                              fontSize: 11,
                              fontWeight: FontWeight.w600,
                              color: AppTokens.primaryInk,
                            ),
                          ),
                        ),
                        Icon(
                          showSteps
                              ? Icons.keyboard_arrow_up_rounded
                              : Icons.keyboard_arrow_down_rounded,
                          size: 16,
                          color: AppTokens.inkMuted,
                        ),
                      ],
                    ),
                    if (showSteps) ...[
                      const SizedBox(height: 6),
                      ...msg.steps.map(
                        (s) => Padding(
                          padding: const EdgeInsets.only(top: 3),
                          child: Row(
                            mainAxisAlignment: MainAxisAlignment.spaceBetween,
                            children: [
                              Expanded(
                                child: Text(
                                  s.label,
                                  style: AppTheme.monoStyle(
                                    fontSize: 10,
                                    color: s.status == StepLogStatus.error
                                        ? AppTokens.dangerInk
                                        : AppTokens.inkSecondary,
                                  ),
                                ),
                              ),
                              if (s.elapsedSeconds != null)
                                Text(
                                  '${s.elapsedSeconds}s',
                                  style: AppTheme.monoStyle(
                                    fontSize: 10,
                                    color: AppTokens.primaryInk,
                                  ),
                                ),
                            ],
                          ),
                        ),
                      ),
                    ],
                  ],
                ),
              ),
            ),
            const SizedBox(height: 10),
          ],

          if (msg.isError)
            Text(
              msg.content,
              style: const TextStyle(
                fontSize: 13,
                color: AppTokens.dangerInk,
                height: 1.45,
              ),
            )
          else
            MarkdownMessageView(
              content: msg.content,
              streaming: msg.streaming,
            ),
        ],
      ),
    );
  }
}
