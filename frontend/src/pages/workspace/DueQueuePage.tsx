import { ArrowRight, CalendarCheck, NotePencil } from '@phosphor-icons/react'
import { useCallback, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { StatusBadge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import {
  PageHeader,
  WorkspaceEmptyState,
  WorkspaceErrorState,
  WorkspaceSkeletonRows,
} from '../../components/workspace/WorkspaceStates'
import { formatWorkspaceDate, formatWorkspaceMoney } from '../../lib/formatWorkspace'
import { errorText, useAsyncData } from '../../lib/useAsyncData'
import { workspaceApi } from '../../lib/workspaceApi'
import { useAuth } from '../../state/AuthContext'
import type { WorkspaceSummary } from '../../types/workspace'

const WINDOWS = [
  { id: 'all', label: 'All' },
  { id: 'overdue', label: 'Overdue' },
  { id: 'due_today', label: 'Due today' },
  { id: 'upcoming', label: 'Upcoming' },
] as const

export function DueQueuePage() {
  const { activeWorkspace } = useAuth()
  if (!activeWorkspace) return null
  return <DueQueueView key={activeWorkspace.id} workspace={activeWorkspace} />
}

function DueQueueView({ workspace }: { workspace: WorkspaceSummary }) {
  const { config, can } = useAuth()
  const [params, setParams] = useSearchParams()
  const [days, setDays] = useState(7)
  const [creating, setCreating] = useState(false)
  const [created, setCreated] = useState<{ new_reminders: number; skipped_duplicates: number } | null>(null)
  const [createError, setCreateError] = useState<string | null>(null)

  const load = useCallback(
    () => workspaceApi.getDue(config, workspace.id, 'all', days),
    [config, workspace.id, days],
  )
  const { data, error, loading, reload } = useAsyncData(load, 'Unable to load the due queue.')

  const items = data?.eligible_payments ?? []
  const current = WINDOWS.find((item) => item.id === params.get('window'))?.id ?? 'all'
  const visible = current === 'all' ? items : items.filter((item) => item.reminder_type === current)

  async function createDrafts() {
    setCreating(true)
    setCreated(null)
    setCreateError(null)
    try {
      setCreated(await workspaceApi.createDrafts(config, workspace.id, days))
      reload()
    } catch (caught) {
      setCreateError(errorText(caught, 'Drafts could not be created.'))
    } finally {
      setCreating(false)
    }
  }

  return (
    <>
      <PageHeader
        eyebrow="Due & return queue"
        title="Who needs a reminder"
        description="Payments that are overdue, due today or coming up. Drafts are created for review and never sent from here."
        actions={
          <>
            <label className="flex items-center gap-2 text-sm text-[var(--color-ink-secondary)]">
              Look ahead
              <select className="form-control ws-days" value={days} onChange={(event) => setDays(Number(event.target.value))}>
                {[3, 7, 14, 30].map((value) => (
                  <option key={value} value={value}>{value} days</option>
                ))}
              </select>
            </label>
            {can('write') ? (
              <Button
                loading={creating}
                disabled={items.length === 0}
                icon={<NotePencil size={16} weight="bold" />}
                onClick={() => void createDrafts()}
              >
                Create drafts
              </Button>
            ) : null}
          </>
        }
      />

      {createError ? <p role="alert" className="ws-inline-error mb-4">{createError}</p> : null}
      {created ? (
        <p role="status" className="ws-inline-success mb-4">
          {created.new_reminders} new {created.new_reminders === 1 ? 'draft' : 'drafts'} created, {created.skipped_duplicates} already existed.{' '}
          <Link to="/app/reminders" className="font-semibold underline">Review drafts</Link>
        </p>
      ) : null}

      {error ? (
        <WorkspaceErrorState message={error} onRetry={reload} />
      ) : (
        <>
          <div className="ws-tabs" role="group" aria-label="Filter by due date">
            {WINDOWS.map((item) => (
              <button
                key={item.id}
                type="button"
                aria-pressed={current === item.id}
                className={`ws-tab is-${item.id} ${current === item.id ? 'active' : ''}`}
                onClick={() => setParams(item.id === 'all' ? {} : { window: item.id }, { replace: true })}
              >
                {item.label}{' '}
                <span className="font-mono">
                  {item.id === 'all' ? items.length : items.filter((due) => due.reminder_type === item.id).length}
                </span>
              </button>
            ))}
          </div>
          {loading ? (
            <Card><WorkspaceSkeletonRows /></Card>
          ) : visible.length === 0 ? (
            <Card>
              <WorkspaceEmptyState
                icon={<CalendarCheck size={22} weight="duotone" />}
                title="No payments in this window"
                description="Try looking further ahead, or add a payment to a borrower."
                action={<Link to="/app/borrowers" className="btn-secondary-link">Open borrowers</Link>}
              />
            </Card>
          ) : (
            <ul className="ws-due-grid">
              {visible.map((item) => (
                <li key={item.payment_id} className="dash-panel">
                  <div className="ws-due-head">
                    <div>
                      <strong>{item.customer_name}</strong>
                      <small className="font-mono">{item.invoice_number} · {item.phone}</small>
                    </div>
                    <StatusBadge status={item.reminder_type} />
                  </div>
                  <p className="ws-due-amount">
                    <span>Return due <span className="font-mono">{formatWorkspaceDate(item.due_date)}</span></span>
                    <strong className="font-mono">{formatWorkspaceMoney(item.amount, item.currency ?? workspace.currency)}</strong>
                  </p>
                  <Link
                    to={`/app/borrowers?borrower=${encodeURIComponent(item.customer_id)}`}
                    className="btn-secondary-link is-small"
                    aria-label={`View ${item.customer_name}`}
                  >
                    View borrower <ArrowRight size={14} weight="bold" aria-hidden="true" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </>
  )
}
