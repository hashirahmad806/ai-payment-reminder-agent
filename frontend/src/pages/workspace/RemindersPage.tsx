import { ArrowsClockwise, ChatCircleText, PaperPlaneTilt } from '@phosphor-icons/react'
import { useCallback, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { StatusBadge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { DispatchDialog } from '../../components/workspace/DispatchDialog'
import {
  PageHeader,
  WorkspaceEmptyState,
  WorkspaceErrorState,
  WorkspaceSkeletonRows,
} from '../../components/workspace/WorkspaceStates'
import { formatPhoneDisplay, resolveReminderDeliveryBadge } from '../../lib/formatters'
import { deliveryLabel, formatWorkspaceDate, formatWorkspaceMoney } from '../../lib/formatWorkspace'
import { errorText, useAsyncData } from '../../lib/useAsyncData'
import { workspaceApi } from '../../lib/workspaceApi'
import { useAuth } from '../../state/AuthContext'
import type { WorkspaceReminder, WorkspaceSummary } from '../../types/workspace'

type Filter = 'pending' | 'approved' | 'sent' | 'failed' | 'all'

const FILTERS: { id: Filter; label: string }[] = [
  { id: 'pending', label: 'To review' },
  { id: 'approved', label: 'Ready to send' },
  { id: 'sent', label: 'Sent' },
  { id: 'failed', label: 'Failed' },
  { id: 'all', label: 'All' },
]

export function RemindersPage() {
  const { activeWorkspace } = useAuth()
  if (!activeWorkspace) return null
  return <RemindersView key={activeWorkspace.id} workspace={activeWorkspace} />
}

function RemindersView({ workspace }: { workspace: WorkspaceSummary }) {
  const { config, can } = useAuth()
  const [params, setParams] = useSearchParams()
  const [filterChoice, setFilterChoice] = useState<Filter | null>(null)
  const [dispatching, setDispatching] = useState<{ items: WorkspaceReminder[]; single: boolean } | null>(null)
  const [syncing, setSyncing] = useState(false)
  const [notice, setNotice] = useState<{ tone: 'success' | 'error'; text: string } | null>(null)

  const load = useCallback(
    () => workspaceApi.listReminders(config, workspace.id, { status: 'all', includeMessage: true }),
    [config, workspace.id],
  )
  const { data, error, loading, reload } = useAsyncData(load, 'Unable to load reminders.')

  const reminders = data?.reminders ?? []
  const canWrite = can('write')
  const requestedId = Number(params.get('reminder')) || null
  const requested = reminders.find((item) => item.reminder_id === requestedId)
  const filter: Filter = filterChoice ?? (requested ? 'all' : 'pending')
  const visible = filter === 'all' ? reminders : reminders.filter((item) => item.status === filter)
  const selected = visible.find((item) => item.reminder_id === requestedId) ?? visible[0] ?? null
  const approved = reminders.filter((item) => item.status === 'approved')

  function select(id: number) {
    setParams({ reminder: String(id) }, { replace: true })
  }

  async function checkDelivery() {
    setSyncing(true)
    setNotice(null)
    try {
      const result = await workspaceApi.syncDelivery(config, workspace.id)
      setNotice({
        tone: 'success',
        text: `Checked ${result.checked} sent messages. ${result.updated} updated.`,
      })
      reload()
    } catch (caught) {
      setNotice({ tone: 'error', text: errorText(caught, 'Delivery status could not be checked.') })
    } finally {
      setSyncing(false)
    }
  }

  return (
    <>
      <PageHeader
        eyebrow="Reminders & delivery"
        title="Review, approve, then send"
        description={
          data?.automatic?.enabled
            ? `Automatic reminders are on: loans due within ${data.automatic.days_before} ${data.automatic.days_before === 1 ? 'day' : 'days'} are sent without approval and appear under Sent. Everything else waits for you.`
            : 'Read each message, approve it, then send. Nothing reaches a borrower without your approval.'
        }
        actions={
          canWrite ? (
            <>
              <Button
                variant="secondary"
                loading={syncing}
                icon={<ArrowsClockwise size={16} weight="bold" />}
                onClick={() => void checkDelivery()}
              >
                Check delivery
              </Button>
              <Button
                disabled={approved.length === 0}
                icon={<PaperPlaneTilt size={16} weight="bold" />}
                onClick={() => setDispatching({ items: approved, single: false })}
              >
                {`Send approved (${approved.length})`}
              </Button>
            </>
          ) : null
        }
      />

      {notice ? (
        <p
          role={notice.tone === 'error' ? 'alert' : 'status'}
          className={`mb-4 ${notice.tone === 'error' ? 'ws-inline-error' : 'ws-inline-success'}`}
        >
          {notice.text}
        </p>
      ) : null}

      {error && !data ? (
        <WorkspaceErrorState message={error} onRetry={reload} />
      ) : loading ? (
        <Card>
          <WorkspaceSkeletonRows />
        </Card>
      ) : (
        <>
          {error ? <p role="alert" className="ws-inline-error mb-4">{error}</p> : null}
          <div className="ws-tabs" role="group" aria-label="Filter reminders">
            {FILTERS.map((item) => (
              <button
                key={item.id}
                type="button"
                aria-pressed={filter === item.id}
                className={`ws-tab ${filter === item.id ? 'active' : ''}`}
                onClick={() => setFilterChoice(item.id)}
              >
                {item.label}{' '}
                <span className="ws-mono">
                  {item.id === 'all'
                    ? reminders.length
                    : reminders.filter((reminder) => reminder.status === item.id).length}
                </span>
              </button>
            ))}
          </div>

          {selected ? (
            <div className="ws-review">
              <ul className="ws-review-list" aria-label="Reminders">
                {visible.map((item) => (
                  <li key={item.reminder_id}>
                    <button
                      type="button"
                      aria-current={item.reminder_id === selected.reminder_id}
                      className="ws-review-item"
                      onClick={() => select(item.reminder_id)}
                    >
                      <span className="flex items-center justify-between gap-3">
                        <strong className="truncate">{item.customer_name}</strong>
                        <span className="ws-mono text-sm font-semibold whitespace-nowrap">
                          {formatWorkspaceMoney(item.amount, item.currency)}
                        </span>
                      </span>
                      <span className="mt-1.5 flex items-center justify-between gap-3">
                        <span className="text-xs text-[var(--color-ink-muted)]">
                          Due {formatWorkspaceDate(item.due_date)}
                        </span>
                        <StatusBadge status={resolveReminderDeliveryBadge(item)} />
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
              <ReviewPanel
                key={`${selected.reminder_id}-${selected.status}`}
                reminder={selected}
                workspace={workspace}
                canWrite={canWrite}
                onDecided={reload}
                onSend={() => setDispatching({ items: [selected], single: true })}
              />
            </div>
          ) : (
            <Card>
              <WorkspaceEmptyState
                icon={<ChatCircleText size={22} weight="duotone" />}
                title={filter === 'pending' ? 'Nothing to review' : 'No reminders here'}
                description={
                  data?.automatic?.enabled
                    ? 'Automatic reminders appear under Sent once they go out. Create drafts from the due queue for anything else.'
                    : 'Create drafts from the due queue and they will appear here. To send without this step, turn on automatic reminders in Settings.'
                }
                action={
                  <Link to="/app/due-queue" className="btn-secondary-link">
                    Open due queue
                  </Link>
                }
              />
            </Card>
          )}
        </>
      )}

      {dispatching ? (
        <DispatchDialog
          items={dispatching.items.map((item) => ({
            id: item.reminder_id,
            name: item.customer_name,
            phone: item.phone,
          }))}
          send={(id, dryRun) =>
            workspaceApi.sendReminders(config, workspace.id, { dry_run: dryRun, reminder_id: id })
          }
          sentHint="Accepted is not delivered yet. Use “Check delivery” to update the status."
          single={dispatching.single}
          onClose={() => setDispatching(null)}
          onSent={reload}
        />
      ) : null}
    </>
  )
}

interface ReviewPanelProps {
  reminder: WorkspaceReminder
  workspace: WorkspaceSummary
  canWrite: boolean
  onDecided: () => void
  onSend: () => void
}

function ReviewPanel({ reminder, workspace, canWrite, onDecided, onSend }: ReviewPanelProps) {
  const { config } = useAuth()
  const [confirmed, setConfirmed] = useState(false)
  const [busy, setBusy] = useState<'approved' | 'rejected' | null>(null)
  const [error, setError] = useState<string | null>(null)

  const message = reminder.message?.trim() ?? ''
  const isRetry = reminder.status === 'failed'
  const needsDecision = reminder.status === 'pending' || isRetry

  async function decide(decision: 'approved' | 'rejected') {
    setBusy(decision)
    setError(null)
    try {
      await workspaceApi.approveReminder(config, workspace.id, reminder.reminder_id, {
        decision,
        reviewer_confirmed: confirmed,
        allow_retry_failed: isRetry && confirmed,
      })
      onDecided()
    } catch (caught) {
      setError(errorText(caught, 'Your decision could not be saved.'))
      setBusy(null)
    }
  }

  return (
    <Card className="ws-review-panel">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold tracking-tight">{reminder.customer_name}</h2>
          <p className="ws-mono mt-0.5 text-sm text-[var(--color-ink-muted)]">
            {formatPhoneDisplay(reminder.phone)}
          </p>
        </div>
        <StatusBadge status={resolveReminderDeliveryBadge(reminder)} />
      </div>

      <dl className="ws-facts">
        <div>
          <dt>Amount</dt>
          <dd className="ws-mono">{formatWorkspaceMoney(reminder.amount, reminder.currency)}</dd>
        </div>
        <div>
          <dt>Due</dt>
          <dd className="ws-mono">{formatWorkspaceDate(reminder.due_date)}</dd>
        </div>
        <div>
          <dt>Invoice</dt>
          <dd className="ws-mono">{reminder.invoice_number}</dd>
        </div>
      </dl>

      <figure className="ws-phone">
        <figcaption>Message preview</figcaption>
        {message ? (
          <blockquote className="ws-phone-bubble">{message}</blockquote>
        ) : (
          <p className="ws-inline-warn">The message text is missing, so this reminder cannot be approved.</p>
        )}
      </figure>

      {reminder.failure_reason ? (
        <p className="ws-inline-error mt-4">Last attempt failed: {reminder.failure_reason}</p>
      ) : null}
      {error ? <p role="alert" className="ws-inline-error mt-4">{error}</p> : null}

      {!canWrite ? (
        <p className="mt-4 text-sm text-[var(--color-ink-muted)]">
          You have read-only access. An operator can review this reminder.
        </p>
      ) : needsDecision ? (
        <div className="mt-5 border-t border-[var(--color-border)] pt-4">
          <label className="flex items-start gap-2.5 text-sm">
            <input
              type="checkbox"
              className="mt-1"
              checked={confirmed}
              onChange={(event) => setConfirmed(event.target.checked)}
            />
            <span>
              {isRetry
                ? 'I checked why this failed and want to allow another attempt.'
                : 'I checked the recipient, amount and message.'}
            </span>
          </label>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button
              disabled={!confirmed || !message || busy !== null}
              loading={busy === 'approved'}
              onClick={() => void decide('approved')}
            >
              {isRetry ? 'Approve retry' : 'Approve'}
            </Button>
            <Button
              variant="secondary"
              disabled={!confirmed || busy !== null}
              loading={busy === 'rejected'}
              onClick={() => void decide('rejected')}
            >
              Reject
            </Button>
          </div>
        </div>
      ) : reminder.status === 'approved' ? (
        <div className="mt-5 border-t border-[var(--color-border)] pt-4">
          <Button icon={<PaperPlaneTilt size={16} weight="bold" />} onClick={onSend}>
            Send this reminder
          </Button>
        </div>
      ) : (
        <p className="mt-4 text-sm text-[var(--color-ink-muted)]">{deliveryLabel(reminder)}</p>
      )}
    </Card>
  )
}
