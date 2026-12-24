import { ArrowRight, Buildings, Check, Database, ShieldCheck, Sparkle, Stack, UsersThree } from '@phosphor-icons/react'
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { Link } from 'react-router-dom'
import { MarkdownMessage } from '../../components/MarkdownMessage'
import { StatusBadge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { formatWorkspaceDate, formatWorkspaceMoney, titleCase } from '../../lib/formatWorkspace'
import { errorText } from '../../lib/useAsyncData'
import { workspaceApi } from '../../lib/workspaceApi'
import { useAuth } from '../../state/AuthContext'
import type {
  WorkspaceAgentReference,
  WorkspaceAgentResponse,
  WorkspaceSummary,
} from '../../types/workspace'

interface Turn {
  id: number
  role: 'user' | 'assistant'
  content: string
  context?: WorkspaceAgentResponse['context']
  references?: WorkspaceAgentReference[]
}

const SUGGESTIONS = [
  'Who is overdue, and by how much?',
  'What is due in the next 7 days?',
  'Which reminders are waiting for approval?',
  'What did borrowers say in the surveys?',
  'Summarise outstanding payments in a table',
]

export function AgentPage() {
  const { activeWorkspace } = useAuth()
  if (!activeWorkspace) return null
  return <AgentView key={activeWorkspace.id} workspace={activeWorkspace} />
}

function plural(count: number, noun: string) {
  return `${count} ${noun}${count === 1 ? '' : 's'}`
}

function AgentView({ workspace }: { workspace: WorkspaceSummary }) {
  const { config } = useAuth()
  const [turns, setTurns] = useState<Turn[]>([])
  const [draft, setDraft] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const logRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    const log = logRef.current
    if (log && turns.length > 0) log.scrollTop = log.scrollHeight
  }, [turns, busy])

  async function ask(question: string) {
    const instruction = question.trim()
    if (!instruction || busy) return
    const history = turns.map(({ role, content }) => ({ role, content }))
    setTurns((previous) => [...previous, { id: previous.length, role: 'user', content: instruction }])
    setDraft('')
    setError(null)
    setBusy(true)
    try {
      const response = await workspaceApi.chat(config, workspace.id, { instruction, history })
      setTurns((previous) => [
        ...previous,
        {
          id: previous.length,
          role: 'assistant',
          content: response.reply,
          context: response.context,
          references: response.references,
        },
      ])
    } catch (caught) {
      // Put the question back so it can be retried without retyping.
      setTurns((previous) => previous.slice(0, -1))
      setDraft(instruction)
      setError(errorText(caught, 'The agent could not answer.'))
    } finally {
      setBusy(false)
    }
  }

  const provider = workspace.ai_provider
  const safeguards = [
    { icon: ShieldCheck, tone: 'secure', title: 'Company isolation', text: 'Questions stay within this company.', status: 'Enforced' },
    { icon: UsersThree, tone: 'review', title: 'Human approval', text: 'The agent cannot approve or send.', status: 'Required' },
    { icon: Stack, tone: 'model', title: 'Preferred AI', text: provider ? titleCase(provider) : 'Choose one in Settings', status: provider ? 'Selected' : 'Not set' },
  ]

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

  return (
    <div className="dash-two-col agent-workspace">
      <section className="dash-panel agent-chat-panel ws-agent" aria-label="Company AI Agent">
        <header className="agent-chat-header">
          <div className="agent-chat-title">
            <span className="agent-chat-mark"><Sparkle size={19} weight="bold" aria-hidden="true" /></span>
            <div>
              <span className="agent-section-kicker">Company AI Agent</span>
              <h2>Portfolio assistant</h2>
              <p>Ask about returns, borrowers, reminders and survey answers.</p>
            </div>
          </div>
          <div className="agent-session-badges">
            <span className="status-pill status-emerald"><span className="pulse-dot" /> Company scoped</span>
            {turns.length > 0 ? (
              <Button size="sm" variant="secondary" disabled={busy} onClick={() => setTurns([])}>
                New conversation
              </Button>
            ) : null}
          </div>
        </header>
        <div ref={logRef} className="agent-thread ws-agent-log" role="log" aria-label="Conversation" aria-busy={busy}>
          {turns.length === 0 ? (
            <div className="my-auto">
              <h3 className="text-xl font-bold">What would you like to know?</h3>
              <p className="mt-1 text-sm text-[var(--color-ink-muted)]">Pick a question, or write your own below.</p>
              <div className="ws-agent-suggestions">
                {SUGGESTIONS.map((suggestion) => (
                  <button key={suggestion} type="button" disabled={busy} onClick={() => void ask(suggestion)}>
                    {suggestion}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            turns.map((turn) =>
              turn.role === 'user' ? (
                <article key={turn.id} className="agent-message agent-message-user ws-agent-turn">
                  <div className="agent-message-label">You</div>
                  <p className="agent-message-copy">{turn.content}</p>
                </article>
              ) : (
                <article key={turn.id} className="agent-message agent-message-assistant ws-agent-turn">
                  <div className="agent-response-heading">
                    <span className="agent-response-mark"><Sparkle size={15} weight="bold" aria-hidden="true" /></span>
                    <div><strong>PayPulse assistant</strong><span>From your company records</span></div>
                  </div>
                  <MarkdownMessage content={turn.content} />
                  {turn.context ? (
                    <p className="ws-agent-read">
                      <Database size={14} weight="bold" />
                      Read {plural(turn.context.borrowers, 'borrower')},{' '}
                      {plural(turn.context.payments, 'payment')},{' '}
                      {plural(turn.context.reminders, 'reminder')} and{' '}
                      {plural(turn.context.surveys ?? 0, 'survey')}
                    </p>
                  ) : null}
                  {turn.references?.length ? (
                    <div className="ws-agent-cards">
                      {turn.references.map((reference) => (
                        <ReferenceCard key={reference.customer_id} reference={reference} />
                      ))}
                    </div>
                  ) : null}
                </article>
              ),
            )
          )}
          {busy ? (
            <p className="ws-agent-thinking" role="status">
              <span className="inline-flex gap-1" aria-hidden="true">
                <i /> <i /> <i />
              </span>
              Reading your records
            </p>
          ) : null}
        </div>
        <form className="agent-composer" onSubmit={submit}>
          {error ? <p role="alert" className="ws-inline-error">{error}</p> : null}
          <label htmlFor="agent-question">Ask the agent</label>
          <div className="agent-prompt-row">
            <textarea
              id="agent-question"
              rows={1}
              className="form-control agent-prompt-input"
              placeholder="Ask about borrowers, returns or reminders"
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={onKeyDown}
            />
            <Button type="submit" size="lg" loading={busy} disabled={!draft.trim()} icon={<ArrowRight size={16} weight="bold" />}>
              Ask agent
            </Button>
          </div>
          <p>The agent reads {workspace.name} only. A person must approve every reminder.</p>
        </form>
      </section>

      <aside className="dash-panel agent-context-panel" aria-label="Company safeguards">
        <div className="agent-context-heading">
          <span className="agent-context-mark"><ShieldCheck size={19} weight="bold" aria-hidden="true" /></span>
          <div>
            <span className="agent-section-kicker">Governance</span>
            <h2>Company safeguards</h2>
          </div>
        </div>
        <p className="agent-context-intro">
          This assistant works inside one company workspace and cannot see another company&rsquo;s borrowers or loans.
        </p>
        <div className="agent-tenant-scope">
          <span className="agent-tenant-icon"><Buildings size={17} weight="bold" aria-hidden="true" /></span>
          <div>
            <span>Active company</span>
            <strong>{workspace.name}</strong>
          </div>
        </div>
        <ul className="agent-safeguard-list">
          {safeguards.map(({ icon: Icon, tone, title, text, status }) => (
            <li key={title}>
              <span className={`agent-safeguard-icon agent-safeguard-${tone}`}><Icon size={17} weight="bold" aria-hidden="true" /></span>
              <div><strong>{title}</strong><span>{text}</span></div>
              <span className="agent-safeguard-status">{status}</span>
            </li>
          ))}
        </ul>
        <div className="agent-policy-note">
          <Check size={16} weight="bold" aria-hidden="true" />
          <span>Approvals and sends are recorded in the company activity log.</span>
        </div>
      </aside>
    </div>
  )
}

function ReferenceCard({ reference }: { reference: WorkspaceAgentReference }) {
  return (
    <article className="ws-agent-card">
      <div className="flex items-center justify-between gap-2">
        <strong className="truncate">{reference.name}</strong>
        {reference.status ? <StatusBadge status={reference.status} /> : null}
      </div>
      {reference.amount !== null ? (
        <p className="mt-1.5 text-[var(--color-ink-secondary)]">
          <span className="ws-mono font-semibold text-[var(--color-ink)]">
            {formatWorkspaceMoney(reference.amount, reference.currency ?? 'PKR')}
          </span>{' '}
          due {formatWorkspaceDate(reference.due_date)}
        </p>
      ) : null}
      <p className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1">
        <Link className="ws-text-link" to={`/app/borrowers?borrower=${encodeURIComponent(reference.customer_id)}`}>
          View borrower <ArrowRight size={13} />
        </Link>
        {reference.pending_reminder_id !== null ? (
          <Link className="ws-text-link" to={`/app/reminders?reminder=${reference.pending_reminder_id}`}>
            Review draft <ArrowRight size={13} />
          </Link>
        ) : null}
      </p>
    </article>
  )
}
