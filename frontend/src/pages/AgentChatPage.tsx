import {
  CaretDown,
  CaretRight,
  CheckCircle,
  CircleNotch,
  Clock,
  PaperPlaneTilt,
  Robot,
  Sparkle,
  StopCircle,
  TerminalWindow,
  WarningCircle,
  Wrench,
} from '@phosphor-icons/react'
import { useEffect, useRef, useState } from 'react'
import { MarkdownMessage } from '../components/MarkdownMessage'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { ApiError, StreamUnsupportedError, apiClient } from '../lib/api'
import type {
  AgentStepLog,
  ChatMessageItem,
  ChatTurn,
  ConnectionSettings,
  HealthResponse,
} from '../types/api'

interface AgentChatPageProps {
  settings: ConnectionSettings
  health: HealthResponse | null
  onRefreshWorkspace: () => void
  onRequireAuth: () => void
}

const SUGGESTED_PROMPTS = [
  'Show all reminders in a clean table',
  'View upcoming payments only',
  'Show summary report counts',
  'List overdue customers and total outstanding',
]

function StepTimeline({
  steps,
  streaming,
  elapsedSeconds,
  toolCount,
  streamMode,
}: {
  steps: AgentStepLog[]
  streaming?: boolean
  elapsedSeconds?: number
  toolCount?: number
  streamMode?: 'sse' | 'rest'
}) {
  const [manualExpanded, setManualExpanded] = useState<boolean | null>(null)
  const expanded = manualExpanded ?? Boolean(streaming)

  if (steps.length === 0) return null

  const toolLabel =
    toolCount !== undefined
      ? `${toolCount} ${toolCount === 1 ? 'tool' : 'tools'}`
      : `${steps.filter((s) => s.kind === 'tool').length} tools`

  const summaryText = streaming
    ? steps[steps.length - 1]?.label || 'Working...'
    : `Completed${elapsedSeconds !== undefined ? ` in ${elapsedSeconds.toFixed(1)}s` : ''} · ${toolLabel}${streamMode === 'rest' ? ' · REST fallback' : ' · Live stream'}`

  return (
    <div className="mb-2.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] overflow-hidden">
      <button
        type="button"
        onClick={() => setManualExpanded((prev) => !(prev ?? Boolean(streaming)))}
        className="w-full px-3 py-2 flex items-center justify-between gap-2 text-xs hover:bg-[var(--color-surface-subtle)]/70 transition-colors text-left"
      >
        <span className="flex items-center gap-2 min-w-0">
          {streaming ? (
            <CircleNotch
              size={14}
              weight="bold"
              className="animate-spin text-[var(--color-primary)] shrink-0"
            />
          ) : (
            <TerminalWindow
              size={14}
              weight="bold"
              className="text-[var(--color-primary)] shrink-0"
            />
          )}
          <span className="font-mono text-[11px] font-medium text-[var(--color-ink-secondary)] truncate">
            {summaryText}
          </span>
        </span>
        <span className="text-[var(--color-ink-muted)] shrink-0">
          {expanded ? <CaretDown size={13} weight="bold" /> : <CaretRight size={13} weight="bold" />}
        </span>
      </button>

      {expanded && (
        <div className="px-3 pb-2.5 pt-1 border-t border-[var(--color-border)]/70 space-y-1.5 bg-[var(--color-surface-subtle)]/40">
          {steps.map((step) => (
            <div
              key={step.id}
              className="flex items-center justify-between gap-3 text-[11px] font-mono"
            >
              <span className="flex items-center gap-2 min-w-0">
                {step.status === 'running' ? (
                  <CircleNotch
                    size={13}
                    weight="bold"
                    className="animate-spin text-[var(--color-primary)] shrink-0"
                  />
                ) : step.status === 'done' ? (
                  <CheckCircle
                    size={13}
                    weight="fill"
                    className="text-[var(--color-primary)] shrink-0"
                  />
                ) : (
                  <WarningCircle
                    size={13}
                    weight="fill"
                    className="text-[var(--color-danger)] shrink-0"
                  />
                )}
                {step.kind === 'tool' && (
                  <Wrench size={12} className="text-[var(--color-ink-muted)] shrink-0" />
                )}
                <span className="truncate text-[var(--color-ink)]">{step.label}</span>
              </span>
              {step.elapsedSeconds !== undefined && (
                <span className="text-[var(--color-ink-muted)] shrink-0 tabular-nums">
                  {step.elapsedSeconds.toFixed(2)}s
                </span>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

export function AgentChatPage({
  settings,
  health,
  onRefreshWorkspace,
  onRequireAuth,
}: AgentChatPageProps) {
  const [messages, setMessages] = useState<ChatMessageItem[]>([])
  const [draft, setDraft] = useState('')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const scrollEndRef = useRef<HTMLDivElement | null>(null)
  const abortRef = useRef<AbortController | null>(null)

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  useEffect(() => {
    return () => {
      abortRef.current?.abort()
    }
  }, [])

  function stopStreaming() {
    abortRef.current?.abort()
    abortRef.current = null
    setSending(false)
    setMessages((prev) =>
      prev.map((msg) =>
        msg.streaming
          ? {
              ...msg,
              streaming: false,
              steps: (msg.steps || []).map((s) =>
                s.status === 'running' ? { ...s, status: 'done' } : s,
              ),
            }
          : msg,
      ),
    )
  }

  async function sendPrompt(text: string) {
    const cleaned = text.trim()
    if (!cleaned || sending) return

    setError(null)
    const historyPayload: ChatTurn[] = messages
      .filter((item) => !item.streaming && item.content.trim().length > 0)
      .slice(-8)
      .map(({ role, content }) => ({ role, content }))

    const userId = `user-${Date.now()}`
    const assistantId = `assistant-${Date.now() + 1}`

    setMessages((prev) => [
      ...prev,
      { id: userId, role: 'user', content: cleaned },
      {
        id: assistantId,
        role: 'assistant',
        content: '',
        streaming: true,
        streamMode: 'sse',
        steps: [{ id: 'init', kind: 'status', label: 'Connecting to agent stream...', status: 'running' }],
      },
    ])
    setDraft('')
    setSending(true)

    const controller = new AbortController()
    abortRef.current = controller

    const updateAssistant = (updater: (item: ChatMessageItem) => ChatMessageItem) => {
      setMessages((prev) => prev.map((m) => (m.id === assistantId ? updater(m) : m)))
    }

    try {
      await apiClient.streamAgentChat(
        settings,
        { instruction: cleaned, history: historyPayload },
        (event) => {
          updateAssistant((curr) => {
            const steps = [...(curr.steps || [])]

            if (event.type === 'status') {
              const markedDone = steps.map((s) =>
                s.kind === 'status' && s.status === 'running' ? { ...s, status: 'done' as const } : s,
              )
              const filtered = markedDone.filter((s) => s.id !== 'init')
              return {
                ...curr,
                steps: [
                  ...filtered,
                  {
                    id: `status-${event.stage}-${filtered.length}`,
                    kind: 'status',
                    label: event.label,
                    status: 'running',
                  },
                ],
              }
            }

            if (event.type === 'tool_start') {
              const updated = steps.map((s) =>
                s.kind === 'status' && s.status === 'running' ? { ...s, status: 'done' as const } : s,
              )
              return {
                ...curr,
                steps: [
                  ...updated,
                  {
                    id: event.tool_call_id || `tool-${updated.length}`,
                    kind: 'tool',
                    toolName: event.tool,
                    label: event.label,
                    status: 'running',
                  },
                ],
              }
            }

            if (event.type === 'tool_done') {
              const idx = steps.findIndex(
                (s) =>
                  s.kind === 'tool' &&
                  (s.id === event.tool_call_id || s.toolName === event.tool) &&
                  s.status === 'running',
              )
              if (idx >= 0) {
                steps[idx] = {
                  ...steps[idx],
                  label: event.tool,
                  status: 'done',
                  elapsedSeconds: event.elapsed_seconds,
                }
              } else {
                steps.push({
                  id: event.tool_call_id || `tool-${steps.length}`,
                  kind: 'tool',
                  toolName: event.tool,
                  label: event.tool,
                  status: 'done',
                  elapsedSeconds: event.elapsed_seconds,
                })
              }
              return { ...curr, steps }
            }

            if (event.type === 'token') {
              const settled = steps.map((s) =>
                s.kind === 'status' && s.status === 'running' ? { ...s, status: 'done' as const } : s,
              )
              return {
                ...curr,
                steps: settled,
                content: curr.content + event.content,
              }
            }

            if (event.type === 'done') {
              return {
                ...curr,
                streaming: false,
                content: curr.content || event.reply,
                toolCount: event.tool_count,
                elapsedSeconds: event.elapsed_seconds,
                steps: steps.map((s) =>
                  s.status === 'running' ? { ...s, status: 'done' as const } : s,
                ),
              }
            }

            return curr
          })
        },
        controller.signal,
      )
      onRefreshWorkspace()
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return
      }

      let activeError: unknown = err
      if (err instanceof StreamUnsupportedError) {
        updateAssistant((curr) => ({
          ...curr,
          streamMode: 'rest',
          steps: [
            { id: 'rest-1', kind: 'status', label: 'Running backend tools & model...', status: 'running' },
          ],
        }))

        const startedAt = performance.now()
        try {
          const restRes = await apiClient.sendAgentChat(settings, {
            instruction: cleaned,
            history: historyPayload,
          })
          const fullReply = restRes.reply
          const chunks = fullReply.match(/\S+\s*/g) || [fullReply]
          let built = ''
          for (let idx = 0; idx < chunks.length; idx += 3) {
            if (controller.signal.aborted) break
            built += chunks.slice(idx, idx + 3).join('')
            updateAssistant((curr) => ({ ...curr, content: built }))
            await new Promise((resolve) => window.setTimeout(resolve, 16))
          }
          const elapsedSec = Math.round(((performance.now() - startedAt) / 1000) * 10) / 10
          updateAssistant((curr) => ({
            ...curr,
            content: fullReply,
            streaming: false,
            elapsedSeconds: elapsedSec,
            steps: [
              { id: 'rest-1', kind: 'status', label: 'Completed via REST endpoint', status: 'done', elapsedSeconds: elapsedSec },
            ],
          }))
          onRefreshWorkspace()
          return
        } catch (fallbackErr) {
          activeError = fallbackErr
        }
      }

      updateAssistant((curr) => ({
        ...curr,
        streaming: false,
        steps: (curr.steps || []).map((s) =>
          s.status === 'running' ? { ...s, status: 'error' } : s,
        ),
      }))
      if (activeError instanceof ApiError) {
        if (activeError.status === 401) {
          onRequireAuth()
        }
        setError(activeError.detail)
      } else {
        setError('Agent request failed unexpectedly.')
      }
    } finally {
      abortRef.current = null
      setSending(false)
    }
  }

  return (
    <div className="space-y-4 animate-fade-up">
      <Card className="p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-[var(--color-primary-soft)] text-[var(--color-primary-ink)] border border-emerald-200 flex items-center justify-center shrink-0">
            <Robot size={20} weight="duotone" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-[var(--color-ink)]">
              LangChain Payment Reminder Agent
            </h2>
            <p className="text-xs text-[var(--color-ink-muted)]">
              {health?.llm_configured
                ? `${health.llm_provider} · ${health.llm_model} · live step-by-step tool execution & token stream`
                : 'Configure GROQ_API_KEY or OPENAI_API_KEY on Render to activate live chat.'}
            </p>
          </div>
        </div>

        <Button
          variant="secondary"
          size="sm"
          disabled={messages.length === 0 || sending}
          onClick={() => {
            setMessages([])
            setError(null)
          }}
        >
          Clear Chat
        </Button>
      </Card>

      <Card className="flex flex-col min-h-[560px] max-h-[75dvh] overflow-hidden">
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {messages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-10 px-4 space-y-5">
              <div className="w-12 h-12 rounded-2xl bg-[var(--color-surface-subtle)] border border-[var(--color-border)] flex items-center justify-center text-[var(--color-primary)]">
                <Sparkle size={24} weight="duotone" />
              </div>
              <div className="space-y-1.5 max-w-md">
                <p className="text-sm font-bold text-[var(--color-ink)]">
                  Live streaming agent console with formatted financial tables
                </p>
                <p className="text-xs text-[var(--color-ink-muted)] leading-relaxed">
                  Watch deterministic database tools execute step-by-step and receive structured payment and reminder tables in real time.
                </p>
              </div>
              <div className="flex flex-wrap justify-center gap-2 max-w-xl">
                {SUGGESTED_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => void sendPrompt(prompt)}
                    className="px-3 py-1.5 rounded-full border border-[var(--color-border)] bg-[var(--color-surface)] hover:bg-[var(--color-primary-soft)] hover:border-emerald-200 hover:text-[var(--color-primary-ink)] text-xs font-medium text-[var(--color-ink-secondary)] transition-colors"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((turn) => (
              <div
                key={turn.id}
                className={[
                  'flex flex-col',
                  turn.role === 'user'
                    ? 'ml-auto items-end max-w-2xl'
                    : 'mr-auto items-start w-full max-w-4xl',
                ].join(' ')}
              >
                <span className="text-[11px] font-semibold text-[var(--color-ink-muted)] mb-1 px-1">
                  {turn.role === 'user' ? 'Operator' : 'PayPulse Agent'}
                </span>

                {turn.role === 'user' ? (
                  <div className="rounded-2xl rounded-br-sm px-4 py-2.5 text-sm leading-relaxed bg-[var(--color-ink)] text-white whitespace-pre-wrap break-words">
                    {turn.content}
                  </div>
                ) : (
                  <div className="w-full rounded-2xl rounded-bl-sm bg-[var(--color-surface-subtle)]/75 border border-[var(--color-border)] p-4">
                    {turn.steps && turn.steps.length > 0 && (
                      <StepTimeline
                        steps={turn.steps}
                        streaming={turn.streaming}
                        elapsedSeconds={turn.elapsedSeconds}
                        toolCount={turn.toolCount}
                        streamMode={turn.streamMode}
                      />
                    )}

                    {turn.content ? (
                      <MarkdownMessage content={turn.content} streaming={turn.streaming} />
                    ) : (
                      turn.streaming && (
                        <div className="flex items-center gap-2 text-xs text-[var(--color-ink-muted)] py-1">
                          <Clock size={14} />
                          <span>Awaiting streamed tokens from model...</span>
                        </div>
                      )
                    )}
                  </div>
                )}
              </div>
            ))
          )}

          <div ref={scrollEndRef} />
        </div>

        {error && (
          <div className="mx-5 mb-3 flex items-start gap-2 p-3 rounded-xl bg-[var(--color-danger-soft)] border border-[var(--color-danger-border)] text-xs text-[var(--color-danger-ink)]">
            <WarningCircle size={16} weight="fill" className="shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <form
          onSubmit={(event) => {
            event.preventDefault()
            void sendPrompt(draft)
          }}
          className="p-4 border-t border-[var(--color-border)] bg-[var(--color-surface)] flex items-end gap-3"
        >
          <textarea
            rows={2}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.nativeEvent.isComposing) return
              if (event.key === 'Enter' && !event.shiftKey) {
                event.preventDefault()
                void sendPrompt(draft)
              }
            }}
            placeholder="Ask the agent (e.g. 'Show all reminders' or 'Create pending drafts for upcoming payments')..."
            aria-label="Agent prompt"
            className="flex-1 resize-none rounded-xl border border-[var(--color-border)] px-3.5 py-2.5 text-sm text-[var(--color-ink)] focus:outline-none focus:border-[var(--color-primary)]"
          />
          {sending ? (
            <Button
              type="button"
              variant="secondary"
              size="lg"
              onClick={stopStreaming}
              icon={<StopCircle size={16} weight="bold" />}
            >
              Stop
            </Button>
          ) : (
            <Button
              type="submit"
              variant="primary"
              size="lg"
              disabled={!draft.trim()}
              icon={<PaperPlaneTilt size={16} weight="bold" />}
            >
              Send
            </Button>
          )}
        </form>
      </Card>
    </div>
  )
}
