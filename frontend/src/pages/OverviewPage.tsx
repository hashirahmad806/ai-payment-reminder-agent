import {
  ArrowRight,
  Lightning,
  PaperPlaneTilt,
  PlusCircle,
  ShieldCheck,
} from '@phosphor-icons/react'
import { useMemo, useState } from 'react'
import { formatPhoneDisplay, formatPKR, formatShortDate, resolveReminderDeliveryBadge } from '../lib/formatters'
import type {
  DuePaymentItem,
  NavRoute,
  ReminderHistoryItem,
  SummaryReportResponse,
  WhatsAppStatusResponse,
} from '../types/api'
import { WhatsAppDiagnosticsBanner } from '../components/WhatsAppDiagnosticsBanner'
import { StatusBadge } from '../components/ui/Badge'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { SkeletonBlock, TableSkeleton } from '../components/ui/Skeleton'

type WorkbenchFilter = 'all' | 'overdue' | 'due_today' | 'upcoming'

interface OverviewPageProps {
  loading: boolean
  summary: SummaryReportResponse | null
  whatsappStatus: WhatsAppStatusResponse | null
  duePayments: DuePaymentItem[]
  reminders: ReminderHistoryItem[]
  creatingDrafts: boolean
  onCreateDrafts: () => void
  onReviewReminder: (reminder: ReminderHistoryItem) => void
  onDispatchReminder: (reminder: ReminderHistoryItem) => void
  onNavigate: (route: NavRoute, reminderStatusFilter?: string) => void
}

export function OverviewPage({
  loading,
  summary,
  whatsappStatus,
  duePayments,
  reminders,
  creatingDrafts,
  onCreateDrafts,
  onReviewReminder,
  onDispatchReminder,
  onNavigate,
}: OverviewPageProps) {
  const [filter, setFilter] = useState<WorkbenchFilter>('all')

  const reminderByPaymentKey = useMemo(() => {
    const map = new Map<string, ReminderHistoryItem>()
    for (const item of reminders) {
      const key = `${item.payment_id}:${item.reminder_type}`
      if (!map.has(key)) {
        map.set(key, item)
      }
    }
    return map
  }, [reminders])

  const filteredDue = useMemo(() => {
    if (filter === 'all') return duePayments
    return duePayments.filter((item) => item.reminder_type === filter)
  }, [duePayments, filter])

  const totalPayments = summary?.total_payments || 0
  const overdueCount = summary?.payments_by_status?.overdue || 0
  const pendingPaymentCount = summary?.payments_by_status?.pending || 0
  const paidCount = summary?.payments_by_status?.paid || 0
  const safeDenominator = Math.max(1, overdueCount + pendingPaymentCount + paidCount)

  const pipelineRows = [
    {
      key: 'pending',
      label: 'Pending Approval',
      count: summary?.reminders_by_status?.pending ?? 0,
      dotClass: 'bg-amber-400',
    },
    {
      key: 'approved',
      label: 'Approved Ready',
      count: summary?.reminders_by_status?.approved ?? 0,
      dotClass: 'bg-[var(--color-primary)]',
    },
    {
      key: 'sent',
      label: 'Queued / Sent',
      count: summary?.reminders_by_status?.sent ?? 0,
      dotClass: 'bg-amber-500',
    },
    {
      key: 'failed',
      label: 'Failed',
      count: summary?.reminders_by_status?.failed ?? 0,
      dotClass: 'bg-[var(--color-danger)]',
    },
  ]

  const filterButtons: { id: WorkbenchFilter; label: string }[] = [
    { id: 'all', label: 'All' },
    { id: 'overdue', label: 'Overdue' },
    { id: 'due_today', label: 'Due Today' },
    { id: 'upcoming', label: 'Upcoming' },
  ]

  return (
    <div className="space-y-6 animate-fade-up">
      <WhatsAppDiagnosticsBanner status={whatsappStatus} />
      {/* Asymmetrical Fintech Bento Grid (8/4 Split matching Stitch Emerald Ledger) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <Card className="lg:col-span-8 p-6 sm:p-7 flex flex-col justify-between gap-6">
          {loading && !summary ? (
            <div className="space-y-5">
              <SkeletonBlock className="h-4 w-36" />
              <SkeletonBlock className="h-12 w-64" />
              <SkeletonBlock className="h-3.5 w-full rounded-full" />
              <div className="flex gap-6">
                <SkeletonBlock className="h-4 w-24" />
                <SkeletonBlock className="h-4 w-24" />
                <SkeletonBlock className="h-4 w-20" />
              </div>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="space-y-2">
                  <span className="text-[11px] font-semibold uppercase tracking-widest text-[var(--color-ink-muted)] block">
                    Total Outstanding Receivables
                  </span>
                  <div className="flex flex-wrap items-baseline gap-3">
                    <span className="text-3xl sm:text-5xl font-bold tracking-tight text-[var(--color-ink)] font-mono tabular-nums">
                      {formatPKR(summary?.total_outstanding_amount ?? 0)}
                    </span>
                    <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-[var(--color-primary-soft)] text-[var(--color-primary-ink)] text-xs font-semibold">
                      {summary?.approved_ready_to_send_count ?? 0} approved ready
                    </span>
                  </div>
                </div>

                <div className="text-left sm:text-right">
                  <span className="text-xs font-medium text-[var(--color-ink-muted)] block">
                    Tracked Invoices
                  </span>
                  <span className="text-sm font-semibold text-[var(--color-ink)] font-mono tabular-nums mt-0.5 block">
                    {totalPayments} Invoices
                  </span>
                </div>
              </div>

              <div className="space-y-3">
                <div className="w-full h-3.5 rounded-full bg-[var(--color-surface-subtle)] overflow-hidden flex gap-0.5">
                  <div
                    className="h-full bg-rose-500 transition-all duration-500"
                    style={{ width: `${(overdueCount / safeDenominator) * 100}%` }}
                    title={`Overdue: ${overdueCount}`}
                  />
                  <div
                    className="h-full bg-amber-400 transition-all duration-500"
                    style={{ width: `${(pendingPaymentCount / safeDenominator) * 100}%` }}
                    title={`Pending: ${pendingPaymentCount}`}
                  />
                  <div
                    className="h-full bg-[var(--color-primary)] transition-all duration-500"
                    style={{ width: `${(paidCount / safeDenominator) * 100}%` }}
                    title={`Paid: ${paidCount}`}
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
                  <div className="flex flex-wrap items-center gap-5">
                    <div className="flex items-center gap-2 text-xs">
                      <span className="w-2.5 h-2.5 rounded-full bg-rose-500" />
                      <span className="font-medium text-[var(--color-ink-muted)]">Overdue</span>
                      <span className="font-bold font-mono tabular-nums text-[var(--color-ink)]">
                        ({overdueCount})
                      </span>
                    </div>
                    <div className="flex items-center gap-2 text-xs">
                      <span className="w-2.5 h-2.5 rounded-full bg-amber-400" />
                      <span className="font-medium text-[var(--color-ink-muted)]">Pending</span>
                      <span className="font-bold font-mono tabular-nums text-[var(--color-ink)]">
                        ({pendingPaymentCount})
                      </span>
                    </div>
                    <div className="flex items-center gap-2 text-xs">
                      <span className="w-2.5 h-2.5 rounded-full bg-[var(--color-primary)]" />
                      <span className="font-medium text-[var(--color-ink-muted)]">Paid</span>
                      <span className="font-bold font-mono tabular-nums text-[var(--color-ink)]">
                        ({paidCount})
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => onNavigate('customers')}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--color-primary-ink)] hover:underline"
                  >
                    <span>Inspect Invoices</span>
                    <ArrowRight size={13} weight="bold" />
                  </button>
                </div>
              </div>
            </>
          )}
        </Card>

        <Card className="lg:col-span-4 p-6 flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold tracking-tight text-[var(--color-ink)]">
                Pipeline Queue
              </h2>
              <p className="text-xs text-[var(--color-ink-muted)] mt-0.5">
                {summary?.total_reminders ?? 0} total reminder records
              </p>
            </div>
            <Lightning size={18} className="text-[var(--color-ink-muted)]" />
          </div>

          <div className="flex flex-col gap-2">
            {pipelineRows.map((row) => (
              <button
                key={row.key}
                type="button"
                onClick={() => onNavigate('reminders', row.key)}
                className="flex items-center justify-between px-3.5 py-2.5 rounded-lg bg-[var(--color-surface-subtle)]/75 hover:bg-[var(--color-surface-subtle)] border border-transparent hover:border-[var(--color-border)] transition-colors text-left"
              >
                <span className="flex items-center gap-2.5">
                  <span className={`w-2 h-2 rounded-full ${row.dotClass}`} />
                  <span className="text-xs font-medium text-[var(--color-ink)]">
                    {row.label}
                  </span>
                </span>
                <span className="text-sm font-bold font-mono tabular-nums text-[var(--color-ink)]">
                  {row.count}
                </span>
              </button>
            ))}
          </div>
        </Card>
      </div>

      {/* Bottom Full-Width Due Payments & Reminder Dispatch Workbench */}
      <Card className="overflow-hidden">
        <div className="px-6 py-5 border-b border-[var(--color-border)] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <h2 className="text-base font-bold tracking-tight text-[var(--color-ink)]">
              Due Payments & Reminder Dispatch Workbench
            </h2>
            <span className="px-2 py-0.5 rounded-md bg-[var(--color-surface-subtle)] text-[var(--color-ink-muted)] text-xs font-mono tabular-nums font-semibold">
              {filteredDue.length}
            </span>
          </div>

          <div
            className="flex flex-wrap items-center gap-1 bg-[var(--color-surface-subtle)] p-1 rounded-lg"
            role="tablist"
            aria-label="Filter due payments by classification"
          >
            {filterButtons.map((btn) => {
              const active = filter === btn.id
              return (
                <button
                  key={btn.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setFilter(btn.id)}
                  className={[
                    'px-3 py-1.5 rounded-md text-xs transition-all',
                    active
                      ? 'bg-[var(--color-surface)] text-[var(--color-ink)] font-semibold shadow-xs'
                      : 'text-[var(--color-ink-muted)] font-medium hover:text-[var(--color-ink)]',
                  ].join(' ')}
                >
                  {btn.label}
                </button>
              )
            })}
          </div>
        </div>

        {loading && duePayments.length === 0 ? (
          <TableSkeleton rows={5} />
        ) : filteredDue.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <p className="text-sm font-semibold text-[var(--color-ink)]">
              No eligible payments match this filter
            </p>
            <p className="text-xs text-[var(--color-ink-muted)]">
              Try switching to All or adjusting the upcoming window in Due Queue.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[var(--color-surface-subtle)]/60 text-[11px] font-semibold uppercase tracking-wider text-[var(--color-ink-muted)] border-b border-[var(--color-border)]">
                  <th className="py-3 px-6">Customer & Phone</th>
                  <th className="py-3 px-4">Invoice & Due</th>
                  <th className="py-3 px-4 text-right">Amount</th>
                  <th className="py-3 px-4">Stage / Record</th>
                  <th className="py-3 px-4">WhatsApp Message Preview</th>
                  <th className="py-3 px-6 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border)] text-sm">
                {filteredDue.slice(0, 25).map((due) => {
                  const linked = reminderByPaymentKey.get(
                    `${due.payment_id}:${due.reminder_type}`,
                  )
                  return (
                    <tr
                      key={`${due.payment_id}-${due.reminder_type}`}
                      className="hover:bg-[var(--color-surface-subtle)]/40 transition-colors"
                    >
                      <td className="py-3.5 px-6">
                        <div className="flex flex-col">
                          <span className="font-semibold text-[var(--color-ink)]">
                            {due.customer_name}
                          </span>
                          <span className="text-xs font-mono text-[var(--color-ink-muted)] mt-0.5">
                            {formatPhoneDisplay(due.phone)}
                          </span>
                        </div>
                      </td>

                      <td className="py-3.5 px-4">
                        <div className="flex flex-col">
                          <span className="font-mono text-xs font-medium text-[var(--color-ink)]">
                            {due.invoice_number}
                          </span>
                          <span className="text-[11px] text-[var(--color-ink-muted)] mt-0.5">
                            {formatShortDate(due.due_date)}
                          </span>
                        </div>
                      </td>

                      <td className="py-3.5 px-4 text-right font-mono font-semibold tabular-nums text-[var(--color-ink)] whitespace-nowrap">
                        {formatPKR(due.amount)}
                      </td>

                      <td className="py-3.5 px-4">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <StatusBadge status={due.reminder_type} />
                          {linked && <StatusBadge status={resolveReminderDeliveryBadge(linked)} />}
                        </div>
                      </td>

                      <td className="py-3.5 px-4 max-w-xs">
                        <p className="text-xs text-[var(--color-ink-muted)] truncate">
                          {linked?.message ||
                            'No reminder record queued yet — click Create Draft.'}
                        </p>
                      </td>

                      <td className="py-3.5 px-6 text-right whitespace-nowrap">
                        {!linked ? (
                          <Button
                            variant="secondary"
                            size="sm"
                            loading={creatingDrafts}
                            onClick={onCreateDrafts}
                            icon={<PlusCircle size={14} weight="bold" />}
                          >
                            Create Draft
                          </Button>
                        ) : linked.status === 'pending' || linked.status === 'failed' ? (
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => onReviewReminder(linked)}
                            icon={<ShieldCheck size={14} weight="bold" />}
                          >
                            {linked.status === 'failed' ? 'Retry Approval' : 'Review & Approve'}
                          </Button>
                        ) : linked.status === 'approved' ? (
                          <Button
                            variant="primary"
                            size="sm"
                            onClick={() => onDispatchReminder(linked)}
                            icon={<PaperPlaneTilt size={14} weight="bold" />}
                          >
                            Send WhatsApp
                          </Button>
                        ) : (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => onNavigate('reminders', linked.status)}
                          >
                            View Record
                          </Button>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}

        {filteredDue.length > 25 && (
          <div className="px-6 py-3 border-t border-[var(--color-border)] bg-[var(--color-surface-subtle)]/40 flex items-center justify-between text-xs">
            <span className="text-[var(--color-ink-muted)]">
              Showing 25 of {filteredDue.length} classified payments
            </span>
            <button
              type="button"
              onClick={() => onNavigate('due-queue')}
              className="font-semibold text-[var(--color-primary-ink)] hover:underline"
            >
              Open full Due Queue
            </button>
          </div>
        )}
      </Card>
    </div>
  )
}
