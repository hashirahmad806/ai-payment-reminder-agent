import {
  ArrowUp,
  ChartPieSlice,
  ChatsCircle,
  ClockCountdown,
  Plus,
  ShieldCheck,
  Sparkle,
  Trash,
  WarningCircle,
} from '@phosphor-icons/react'
import { useCallback, useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { useSearchParams } from 'react-router-dom'
import { AgentAnswer } from '../../components/workspace/AgentAnswer'
import { Button } from '../../components/ui/Button'
import { errorText, useAsyncData } from '../../lib/useAsyncData'
import { workspaceApi } from '../../lib/workspaceApi'
import { useAuth } from '../../state/AuthContext'
import type { AgentMessage, AgentStreamEvent, WorkspaceSummary } from '../../types/workspace'

const SUGGESTIONS = [
  { icon: WarningCircle, title: 'Who is late?', question: 'Who is overdue, and by how much?' },
  { icon: ClockCountdown, title: 'This week', question: 'What is due in the next 7 days?' },
  { icon: ShieldCheck, title: 'Waiting for me', question: 'Which reminders are waiting for approval?' },
  { icon: ChartPieSlice, title: 'The big picture', question: 'Summarise what is still to collect in a table' },
]

interface Extra {
  conversationId: string
  message: AgentMessage
}

export function AgentPage() {
  const { activeWorkspace } = useAuth()
  if (!activeWorkspace) return null
  return <AgentView key={activeWorkspace.id} workspace={activeWorkspace} />
}

function AgentView({ workspace }: { workspace: WorkspaceSummary }) {
  const { config } = useAuth()
  const [params, setParams] = useSearchParams()
  const draftKey = `paypulse.agentDraft.${workspace.id}`
  const [draft, setDraft] = useState(() => sessionStorage.getItem(draftKey) ?? '')
  const [streaming, setStreaming] = useState<number | null>(null)
  const [sending, setSending] = useState(false)
  const [extra, setExtra] = useState<Extra[]>([])
  const [error, setError] = useState<string | null>(null)
  const [showHistory, setShowHistory] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null)
  const logRef = useRef<HTMLDivElement | null>(null)

  const loadList = useCallback(
    async () => (await workspaceApi.listConversations(config, workspace.id)).conversations,
    [config, workspace.id],
  )
  const list = useAsyncData(loadList, 'Your earlier chats could not be loaded.')

  // With no chat in the address, the latest one opens, so a refresh never looks empty.
  const asked = params.get('chat')
  const chatId = asked === 'new' ? null : (asked ?? list.data?.[0]?.id ?? null)

  const loadThread = useCallback(
    async () => (chatId ? (await workspaceApi.getConversation(config, workspace.id, chatId)).messages : []),
    [config, workspace.id, chatId],
  )
  const thread = useAsyncData(loadThread, 'This chat could not be loaded.')

  const byId = new Map<number, AgentMessage>()
  for (const message of thread.data ?? []) byId.set(message.id, message)
  for (const item of extra) if (item.conversationId === chatId) byId.set(item.message.id, item.message)
  const messages = [...byId.values()].sort((a, b) => a.id - b.id)
  const last = messages.at(-1)
  const busy = sending || last?.status === 'working'

  // An answer started before a refresh is still being written on the server: ask until it lands.
  const waiting = !sending && last?.status === 'working'
  const reloadThread = thread.reload
  useEffect(() => {
    if (!waiting) return
    const timer = setInterval(reloadThread, 2000)
    return () => clearInterval(timer)
  }, [waiting, reloadThread])

  const toBottom = useCallback(() => {
    const log = logRef.current
    if (log) log.scrollTop = log.scrollHeight
  }, [])
  useEffect(toBottom, [toBottom, messages.length, last?.status, chatId])

  function keepDraft(value: string) {
    setDraft(value)
    sessionStorage.setItem(draftKey, value)
  }

  function open(id: string) {
    setError(null)
    setShowHistory(false)
    setConfirmDelete(null)
    setParams({ chat: id })
  }

  async function ask(question: string) {
    const instruction = question.trim()
    if (!instruction || busy) return
    setError(null)
    setSending(true)
    keepDraft('')
    let conversationId = chatId
    let answer: AgentMessage | null = null

    const update = (change: (current: AgentMessage) => AgentMessage) => {
      if (!answer) return
      const next = change(answer)
      answer = next
      setExtra((items) => items.map((item) => (item.message.id === next.id ? { ...item, message: next } : item)))
    }

    const onEvent = (event: AgentStreamEvent) => {
      if (event.type === 'start') {
        conversationId = event.conversation.id
        answer = event.answer
        setStreaming(event.answer.id)
        const added = [event.question, event.answer].map((message) => ({ conversationId: event.conversation.id, message }))
        setExtra((items) => [...items, ...added])
        setParams({ chat: event.conversation.id }, { replace: true })
        list.reload()
      } else if (event.type === 'token') {
        update((current) => ({ ...current, content: current.content + event.text }))
      } else if (event.type === 'reset') {
        update((current) => ({ ...current, content: '', steps: [] }))
      } else if (event.type === 'step') {
        const step = { id: event.id, label: event.label, done: event.done }
        update((current) => ({
          ...current,
          steps: current.steps.some((item) => item.id === step.id)
            ? current.steps.map((item) => (item.id === step.id ? step : item))
            : [...current.steps, step],
        }))
      } else {
        update(() => event.message)
      }
    }

    try {
      await workspaceApi.askAgent(
        config,
        workspace.id,
        { question: instruction, ...(chatId ? { conversation_id: chatId } : {}) },
        onEvent,
      )
    } catch (caught) {
      const started = answer as AgentMessage | null
      if (started) {
        // The server has the question: drop the half answer and read the saved one.
        setExtra((items) => items.filter((item) => item.message.id !== started.id))
        setStreaming(null)
        reloadThread()
      } else {
        keepDraft(instruction)
      }
      setError(errorText(caught, 'The agent could not answer.'))
    } finally {
      setSending(false)
      if (conversationId) list.reload()
    }
  }

  async function remove(id: string) {
    setError(null)
    try {
      await workspaceApi.deleteConversation(config, workspace.id, id)
      setConfirmDelete(null)
      if (id === chatId) setParams({ chat: 'new' })
      list.reload()
    } catch (caught) {
      setError(errorText(caught, 'The chat could not be deleted.'))
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    void ask(draft)
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault()
      void ask(draft)
    }
  }

  const conversations = list.data ?? []
  const loadError = thread.error ?? list.error
  const opening = messages.length === 0 && (list.loading || (chatId !== null && thread.loading))

  return (
    <div className="ws-chat">
      <aside className={`ws-chat-history ${showHistory ? 'is-open' : ''}`} aria-label="Your chats">
        <Button icon={<Plus size={15} weight="bold" />} onClick={() => open('new')}>New chat</Button>
        {conversations.length === 0 ? (
          <p className="ws-chat-none">Your chats are saved here.</p>
        ) : (
          <ul>
            {conversations.map((item) => (
              <li key={item.id} className={item.id === chatId ? 'is-current' : ''}>
                <button type="button" className="ws-chat-open" aria-current={item.id === chatId || undefined} onClick={() => open(item.id)}>
                  {item.title}
                </button>
                {confirmDelete === item.id ? (
                  <button type="button" className="ws-chat-confirm" onClick={() => void remove(item.id)}>Delete?</button>
                ) : (
                  <button type="button" className="ws-chat-delete" aria-label={`Delete chat: ${item.title}`} onClick={() => setConfirmDelete(item.id)}>
                    <Trash size={14} weight="bold" aria-hidden="true" />
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </aside>

      <section className="ws-chat-panel" aria-label="Company AI Agent">
        <header className="ws-chat-header">
          <span className="ws-answer-mark" aria-hidden="true"><Sparkle size={18} weight="fill" /></span>
          <div>
            <h2>Ask your loan book</h2>
            <p><span className="ws-chat-dot" aria-hidden="true" /> Reads {workspace.name} only. It can draft a reminder, but never sends one</p>
          </div>
          <button type="button" className="ws-chat-toggle" aria-expanded={showHistory} onClick={() => setShowHistory((value) => !value)}>
            <ChatsCircle size={18} weight="bold" aria-hidden="true" /> Chats
          </button>
        </header>

        <div ref={logRef} className="ws-chat-log" role="log" aria-label="Conversation">
          {opening ? (
            <p className="ws-agent-thinking" role="status">Opening your chat</p>
          ) : messages.length === 0 ? (
            <div className="ws-chat-welcome">
              <h2>What would you like to know?</h2>
              <p>I look up your borrowers, loans, reminders and survey answers, and show you what I checked.</p>
              <div className="ws-chat-suggestions">
                {SUGGESTIONS.map(({ icon: Icon, title, question }) => (
                  <button key={question} type="button" disabled={busy} onClick={() => void ask(question)}>
                    <Icon size={20} weight="duotone" aria-hidden="true" />
                    <strong>{title}</strong>
                    <span>{question}</span>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((message, index) =>
              message.role === 'user' ? (
                <p key={message.id} className="ws-question">{message.content}</p>
              ) : (
                <AgentAnswer
                  key={message.id}
                  message={message}
                  live={message.id === streaming}
                  onGrow={toBottom}
                  onRetry={index === messages.length - 1 && !busy ? () => void ask(messages[index - 1]?.content ?? '') : undefined}
                />
              ),
            )
          )}
        </div>

        <form className="ws-chat-composer" onSubmit={submit}>
          {error || loadError ? <p role="alert" className="ws-inline-error">{error ?? loadError}</p> : null}
          <div className="ws-chat-input">
            <label htmlFor="agent-question" className="sr-only">Ask the agent</label>
            <textarea
              id="agent-question"
              rows={1}
              maxLength={2000}
              placeholder="Ask about your loans"
              value={draft}
              onChange={(event) => keepDraft(event.target.value)}
              onKeyDown={onKeyDown}
            />
            <Button type="submit" aria-label="Send question" loading={busy} disabled={!draft.trim()} icon={<ArrowUp size={16} weight="bold" />}>
              Send
            </Button>
          </div>
        </form>
      </section>
    </div>
  )
}
