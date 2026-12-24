import { ArrowClockwise, ArrowRight, CheckCircle, CircleNotch, Sparkle, WarningCircle } from '@phosphor-icons/react'
import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import { formatWorkspaceDate, formatWorkspaceMoney } from '../../lib/formatWorkspace'
import { useTypedText } from '../../lib/useTypedText'
import type { AgentMessage, WorkspaceAgentReference } from '../../types/workspace'
import { MarkdownMessage } from '../MarkdownMessage'
import { StatusBadge } from '../ui/Badge'
import { Button } from '../ui/Button'

interface Props {
  message: AgentMessage
  /** True for the answer being written in this tab. */
  live: boolean
  onGrow: () => void
  onRetry?: () => void
}

export function AgentAnswer({ message, live, onGrow, onRetry }: Props) {
  const text = useTypedText(message.content, live)
  const working = message.status === 'working'
  const writing = working || text.length < message.content.length

  useEffect(() => {
    if (live) onGrow()
  }, [live, text, message.steps.length, onGrow])

  return (
    <article className="ws-answer" aria-busy={working}>
      <span className="ws-answer-mark" aria-hidden="true"><Sparkle size={16} weight="fill" /></span>
      <div className="ws-answer-body">
        <p className="ws-answer-name">PayPulse assistant</p>
        {message.steps.length > 0 ? (
          <ul className="ws-steps-live" aria-label="What the assistant checked">
            {message.steps.map((step, index) => (
              <li key={step.id ?? index} className={step.done === false ? 'is-running' : ''}>
                {step.done === false
                  ? <CircleNotch size={15} weight="bold" className="ws-spin" aria-hidden="true" />
                  : <CheckCircle size={15} weight="fill" aria-hidden="true" />}
                {step.label}
              </li>
            ))}
          </ul>
        ) : null}
        {message.status === 'failed' ? (
          <div className="ws-answer-failed" role="alert">
            <p><WarningCircle size={16} weight="bold" aria-hidden="true" /> {message.content}</p>
            {onRetry ? (
              <Button size="sm" variant="secondary" icon={<ArrowClockwise size={14} weight="bold" />} onClick={onRetry}>
                Ask again
              </Button>
            ) : null}
          </div>
        ) : text ? (
          <MarkdownMessage content={text} streaming={writing} />
        ) : (
          <p className="ws-agent-thinking" role="status">
            <span className="inline-flex gap-1" aria-hidden="true"><i /> <i /> <i /></span>
            {message.steps.length > 0 ? 'Writing the answer' : 'Thinking'}
          </p>
        )}
        {!writing && message.references.length > 0 ? (
          <div className="ws-agent-cards">
            {message.references.map((reference) => <ReferenceCard key={reference.customer_id} reference={reference} />)}
          </div>
        ) : null}
      </div>
    </article>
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
