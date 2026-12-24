import { ArrowRight, CheckCircle, UploadSimple } from '@phosphor-icons/react'
import { useCallback } from 'react'
import { Link } from 'react-router-dom'
import { StatusBadge } from '../../components/ui/Badge'
import { Card } from '../../components/ui/Card'
import { ComingDueChart, LatenessChart } from '../../components/workspace/OverviewCharts'
import { SettlingNumber } from '../../components/workspace/SettlingNumber'
import { PageHeader, WorkspaceErrorState, WorkspaceSkeletonRows } from '../../components/workspace/WorkspaceStates'
import { formatWorkspaceDate, formatWorkspaceMoney } from '../../lib/formatWorkspace'
import { loanStats, localToday } from '../../lib/loanStats'
import { useAsyncData } from '../../lib/useAsyncData'
import { workspaceApi } from '../../lib/workspaceApi'
import { useAuth } from '../../state/AuthContext'
import type { WorkspaceSummary } from '../../types/workspace'

export function OverviewPage() {
  const { activeWorkspace } = useAuth()
  if (!activeWorkspace) return null
  return <OverviewView key={activeWorkspace.id} workspace={activeWorkspace} />
}

function OverviewView({ workspace }: { workspace: WorkspaceSummary }) {
  const { config } = useAuth()
  const load = useCallback(async () => {
    const [summary, ledger, drafts, due] = await Promise.all([
      workspaceApi.getSummary(config, workspace.id),
      workspaceApi.listPayments(config, workspace.id),
      workspaceApi.listReminders(config, workspace.id, { status: 'pending', limit: 3, includeMessage: false }),
      workspaceApi.getDue(config, workspace.id, 'all', 7),
    ])
    const stats = loanStats(ledger.payments, workspace.currency, localToday())
    return { summary, stats, payments: ledger.payments, drafts: drafts.reminders, due: due.eligible_payments }
  }, [config, workspace.id, workspace.currency])
  const { data, error, reload } = useAsyncData(load, 'Unable to load workspace records.')

  const header = (
    <PageHeader
      eyebrow="Overview"
      title="Today at a glance"
      description={`What ${workspace.name} is owed, and what to do next.`}
      actions={
        <>
          <Link to="/app/borrowers/import" className="btn-secondary-link">
            <UploadSimple size={15} weight="bold" aria-hidden="true" /> Import borrowers
          </Link>
          <Link to="/app/due-queue" className="btn-secondary-link">
            Open return queue <ArrowRight size={15} weight="bold" aria-hidden="true" />
          </Link>
        </>
      }
    />
  )

  if (!data) {
    return (
      <>
        {header}
        {error ? (
          <WorkspaceErrorState message={error} onRetry={reload} />
        ) : (
          <Card>
            <WorkspaceSkeletonRows rows={5} />
          </Card>
        )}
      </>
    )
  }

  const { summary, stats, payments, drafts, due } = data
  const money = (value: number) => formatWorkspaceMoney(value, workspace.currency)
  const overdue = due.filter((item) => item.reminder_type === 'overdue').length
  const today = due.filter((item) => item.reminder_type === 'due_today').length
  const tasks = [
    { count: overdue, one: 'overdue payment to follow up', label: 'overdue payments to follow up', to: '/app/due-queue?window=overdue', tone: 'is-late' },
    { count: today, one: 'payment due today', label: 'payments due today', to: '/app/due-queue?window=due_today' },
    { count: summary.pending_approval_count, one: 'draft waiting for your review', label: 'drafts waiting for your review', to: '/app/reminders', tone: 'is-waiting' },
    { count: summary.approved_ready_count, one: 'approved and ready to send', label: 'approved and ready to send', to: '/app/reminders' },
    { count: summary.survey_attention_count ?? 0, one: 'survey reply needs attention', label: 'survey replies need attention', to: '/app/surveys' },
  ].filter((task) => task.count > 0)
  const lent = stats.collected + stats.open.total
  const share = lent > 0 ? Math.round((stats.collected / lent) * 100) : 0

  const schedule = payments
    .filter((payment) => payment.status !== 'paid')
    .sort((a, b) => a.due_date.localeCompare(b.due_date))
    .slice(0, 6)

  return (
    <div>
      {header}
      {error ? <p role="alert" className="ws-inline-error mb-4">{error}</p> : null}

      {payments.length === 0 ? (
        <section className="ws-hero is-empty">
          <div>
            <h2>Your loan book is empty</h2>
            <p>Bring in your list from Excel or a photo. Nothing is sent to anyone until your team approves it.</p>
            <Link to="/app/borrowers/import" className="ws-hero-button">
              <UploadSimple size={16} weight="bold" aria-hidden="true" /> Add your borrowers
            </Link>
          </div>
        </section>
      ) : (
        <section className="ws-hero" aria-label="Summary">
          <div className="ws-hero-money">
            <span>Still to collect</span>
            <p className="ws-hero-total"><SettlingNumber value={stats.open.total} format={money} /></p>
            <p>
              {stats.open.count} unpaid {stats.open.count === 1 ? 'loan' : 'loans'}, {summary.borrowers_count}{' '}
              {summary.borrowers_count === 1 ? 'borrower' : 'borrowers'} in your book
            </p>
            <div className="ws-meter" role="img" aria-label={`${share}% of all loan money has been collected`}>
              <b style={{ transform: `scaleX(${share / 100})` }} />
            </div>
            <p><strong className="font-mono">{money(stats.collected)}</strong> collected so far, {share}% of everything lent</p>
            <dl>
              <div className={stats.late.total > 0 ? 'is-late' : undefined}>
                <dt>Late now</dt>
                <dd className="font-mono">{money(stats.late.total)}</dd>
              </div>
              <div>
                <dt>Due in 7 days</dt>
                <dd className="font-mono">{money(stats.thisWeek.total)}</dd>
              </div>
            </dl>
          </div>
          <div className="ws-hero-tasks">
            <h2>To do</h2>
            {tasks.length > 0 ? (
              <ul>
                {tasks.map((task) => (
                  <li key={task.label}>
                    <Link to={task.to} className={task.tone}>
                      <span className="font-mono">{task.count}</span>
                      <span>{task.count === 1 ? task.one : task.label}</span>
                      <ArrowRight size={15} weight="bold" aria-hidden="true" />
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p><CheckCircle size={18} weight="fill" aria-hidden="true" /> You are up to date. Nothing needs a decision right now.</p>
            )}
          </div>
        </section>
      )}

      {payments.length > 0 ? (
        <div className="ws-charts">
          <LatenessChart ages={stats.ages} currency={workspace.currency} />
          <ComingDueChart weeks={stats.weeks} currency={workspace.currency} />
        </div>
      ) : null}
      {stats.otherCurrency > 0 ? (
        <p className="ws-section-sub mb-4">
          {stats.otherCurrency} {stats.otherCurrency === 1 ? 'loan is' : 'loans are'} in another currency and not counted above.
        </p>
      ) : null}

      <div className="dash-two-col">
        <section className="dash-panel">
          <div className="ws-panel-head">
            <div>
              <h2>Priority Return Schedule</h2>
              <p>Open payments, earliest first</p>
            </div>
            <Link to="/app/borrowers" className="btn-secondary-link is-small">All loans</Link>
          </div>
          {schedule.length > 0 ? (
            <div className="data-table-wrap">
              <table className="ledger-table ws-table-compact">
                <thead><tr><th>Loan and borrower</th><th>Next return</th><th>Status</th></tr></thead>
                <tbody>
                  {schedule.map((payment) => (
                    <tr key={payment.payment_id}>
                      <td><strong>{payment.customer_name}</strong><small className="font-mono">{payment.invoice_number}</small></td>
                      <td className="font-mono"><strong>{formatWorkspaceMoney(payment.amount, payment.currency)}</strong><small>{formatWorkspaceDate(payment.due_date)}</small></td>
                      <td><StatusBadge status={payment.status} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="ws-empty-inline">No open payments.</p>
          )}
        </section>

        <div className="ws-stack">
          <section className="dash-panel">
            <div className="ws-panel-head">
              <h2>Pending Human Approval</h2>
              <span className={`status-pill ${summary.pending_approval_count > 0 ? 'status-warning' : 'status-neutral'}`}>
                {summary.pending_approval_count} waiting
              </span>
            </div>
            {drafts.length > 0 ? (
              drafts.map((draft) => (
                <div key={draft.reminder_id} className="ws-approval-item">
                  <div>
                    <strong>{draft.customer_name}</strong>
                    <strong className="font-mono">{formatWorkspaceMoney(draft.amount, draft.currency)}</strong>
                  </div>
                  <small className="font-mono">{draft.invoice_number}</small>
                  <Link
                    to={`/app/reminders?reminder=${draft.reminder_id}`}
                    className="btn-secondary-link is-small"
                    aria-label={`Review reminder for ${draft.customer_name}`}
                  >
                    Review reminder
                  </Link>
                </div>
              ))
            ) : (
              <p className="ws-empty-inline">No reminders to approve. Create drafts from the Due &amp; Return Queue.</p>
            )}
          </section>
        </div>
      </div>
    </div>
  )
}
