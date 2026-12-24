import { ArrowRight } from '@phosphor-icons/react'
import { useCallback } from 'react'
import { Link } from 'react-router-dom'
import { StatusBadge } from '../../components/ui/Badge'
import { Card } from '../../components/ui/Card'
import { SettlingNumber } from '../../components/workspace/SettlingNumber'
import { PageHeader, WorkspaceErrorState, WorkspaceSkeletonRows } from '../../components/workspace/WorkspaceStates'
import { formatWorkspaceDate, formatWorkspaceMoney, titleCase } from '../../lib/formatWorkspace'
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
    return { summary, payments: ledger.payments, drafts: drafts.reminders, due: due.eligible_payments }
  }, [config, workspace.id])
  const { data, error, reload } = useAsyncData(load, 'Unable to load workspace records.')

  const header = (
    <PageHeader
      eyebrow="Portfolio overview"
      title="Recovery at a glance"
      description={`Expected returns, overdue exposure and the next actions for ${workspace.name}.`}
      actions={
        <Link to="/app/due-queue" className="btn-secondary-link">
          Open return queue <ArrowRight size={15} weight="bold" aria-hidden="true" />
        </Link>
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

  const { summary, payments, drafts, due } = data
  const money = (value: number) => formatWorkspaceMoney(value, workspace.currency)
  const overdue = due.filter((item) => item.reminder_type === 'overdue').length
  const today = due.filter((item) => item.reminder_type === 'due_today').length
  const tasks = [
    { count: overdue, one: 'overdue payment to follow up', label: 'overdue payments to follow up', to: '/app/due-queue?window=overdue', urgent: true },
    { count: today, one: 'payment due today', label: 'payments due today', to: '/app/due-queue?window=due_today' },
    { count: summary.pending_approval_count, one: 'draft waiting for your review', label: 'drafts waiting for your review', to: '/app/reminders' },
    { count: summary.approved_ready_count, one: 'approved and ready to send', label: 'approved and ready to send', to: '/app/reminders' },
    { count: summary.survey_attention_count ?? 0, one: 'survey reply needs attention', label: 'survey replies need attention', to: '/app/surveys' },
  ].filter((task) => task.count > 0)

  const figures = [
    { label: 'Total principal lent', value: summary.total_principal, note: `Across ${summary.borrowers_count} ${summary.borrowers_count === 1 ? 'borrower' : 'borrowers'}` },
    { label: 'Total expected return', value: summary.total_expected_return, note: `${summary.loans_count} payment ${summary.loans_count === 1 ? 'record' : 'records'}` },
    { label: 'Recovered to date', value: summary.total_recovered, note: 'Marked paid in your ledger', tone: 'is-good' },
    {
      label: 'Overdue return exposure',
      value: summary.overdue_exposure,
      note: overdue > 0 ? `${overdue} ${overdue === 1 ? 'payment needs' : 'payments need'} follow-up` : 'Nothing overdue',
      tone: summary.overdue_exposure > 0 ? 'is-danger' : '',
    },
  ]
  const schedule = payments
    .filter((payment) => payment.status !== 'paid')
    .sort((a, b) => a.due_date.localeCompare(b.due_date))
    .slice(0, 6)

  return (
    <div>
      {header}
      {error ? <p role="alert" className="ws-inline-error mb-4">{error}</p> : null}

      {tasks.length > 0 ? (
        <section className="ws-today" aria-label="Today's work">
          {tasks.map((task, index) => (
            <Link
              key={task.label}
              to={task.to}
              className={`ws-today-item ${task.urgent ? 'is-urgent' : ''}`}
              style={{ animationDelay: `${index * 50}ms` }}
            >
              <span className="ws-today-count">{task.count}</span>
              <span>{task.count === 1 ? task.one : task.label}</span>
            </Link>
          ))}
        </section>
      ) : (
        <p className="ws-inline-success mb-6">
          {payments.length === 0
            ? 'Your workspace is empty. Add a borrower and a payment to begin.'
            : 'You are up to date. Nothing needs a decision right now.'}
        </p>
      )}

      <section className="kpi-grid-4" aria-label="Key figures">
        {figures.map(({ label, value, note, tone }) => (
          <div key={label} className={`kpi-block ${tone ?? ''}`}>
            <span className="ws-kpi-label">{label}</span>
            <p className="ws-kpi-value"><SettlingNumber value={value} format={money} /></p>
            <p className="ws-kpi-note">{note}</p>
          </div>
        ))}
      </section>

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
                <thead><tr><th>Loan and borrower</th><th>Next return</th><th>Due date</th><th>Status</th></tr></thead>
                <tbody>
                  {schedule.map((payment) => (
                    <tr key={payment.payment_id}>
                      <td><strong>{payment.customer_name}</strong><small className="font-mono">{payment.invoice_number}</small></td>
                      <td className="font-mono"><strong>{formatWorkspaceMoney(payment.amount, payment.currency)}</strong></td>
                      <td className="font-mono">{formatWorkspaceDate(payment.due_date)}</td>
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
          <section className="dash-panel ws-infrastructure">
            <span className="eyebrow-pill eyebrow-pill-dark">Connected Infrastructure</span>
            <dl>
              <div><dt>WhatsApp</dt><dd>{workspace.whatsapp_provider ? titleCase(workspace.whatsapp_provider) : 'Not chosen'}</dd></div>
              <div><dt>AI engine</dt><dd>{workspace.ai_provider ? titleCase(workspace.ai_provider) : 'Not chosen'}</dd></div>
              <div><dt>Human approval</dt><dd>Always on</dd></div>
            </dl>
            <Link to="/app/settings">Check connections <ArrowRight size={14} weight="bold" aria-hidden="true" /></Link>
          </section>
        </div>
      </div>
    </div>
  )
}
