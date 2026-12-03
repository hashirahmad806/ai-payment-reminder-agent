import {
  ArrowsClockwise,
  MagnifyingGlass,
  PaperPlaneTilt,
  ShieldCheck,
} from '@phosphor-icons/react'
import { useMemo, useState } from 'react'
import {
  formatDateTime,
  formatPhoneDisplay,
  formatPKR,
  formatShortDate,
  resolveReminderDeliveryBadge,
} from '../lib/formatters'
import type { ReminderHistoryItem, WhatsAppStatusResponse } from '../types/api'
import { WhatsAppDiagnosticsBanner } from '../components/WhatsAppDiagnosticsBanner'
import { StatusBadge } from '../components/ui/Badge'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { TableSkeleton } from '../components/ui/Skeleton'

interface RemindersPageProps {
  loading: boolean
  reminders: ReminderHistoryItem[]
  whatsappStatus: WhatsAppStatusResponse | null
  syncingDelivery?: boolean
  statusFilter: string
  onStatusFilterChange: (nextStatus: string) => void
  onReviewReminder: (reminder: ReminderHistoryItem) => void
  onDispatchSingle: (reminder: ReminderHistoryItem) => void
  onDispatchAllApproved: () => void
  onSyncDelivery?: () => void
}

const STATUS_TABS = [
  { id: 'all', label: 'All' },
  { id: 'pending', label: 'Pending' },
  { id: 'approved', label: 'Approved' },
  { id: 'sent', label: 'Queued / Sent' },
  { id: 'mock_sent', label: 'Mock Sent' },
  { id: 'failed', label: 'Failed / Blocked' },
  { id: 'rejected', label: 'Rejected' },
]

export function RemindersPage({
  loading,
  reminders,
  whatsappStatus,
  syncingDelivery,
  statusFilter,
  onStatusFilterChange,
  onReviewReminder,
  onDispatchSingle,
  onDispatchAllApproved,
  onSyncDelivery,
}: RemindersPageProps) {
  const [search, setSearch] = useState('')

  const approvedCount = useMemo(
    () => reminders.filter((item) => item.status === 'approved').length,
    [reminders],
  )

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return reminders.filter((item) => {
      if (statusFilter !== 'all' && item.status !== statusFilter) {
        return false
      }
      if (!q) return true
      return (
        String(item.reminder_id).includes(q) ||
        item.customer_name.toLowerCase().includes(q) ||
        item.invoice_number.toLowerCase().includes(q) ||
        item.phone.includes(q)
      )
    })
  }, [reminders, statusFilter, search])

  return (
    <div className="space-y-5 animate-fade-up">
      <WhatsAppDiagnosticsBanner status={whatsappStatus} />
      <Card className="p-5 flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-1 bg-[var(--color-surface-subtle)] p-1 rounded-lg">
          {STATUS_TABS.map((tab) => {
            const active = statusFilter === tab.id
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onStatusFilterChange(tab.id)}
                className={[
                  'px-3 py-1.5 rounded-md text-xs transition-all',
                  active
                    ? 'bg-[var(--color-surface)] text-[var(--color-ink)] font-semibold shadow-xs'
                    : 'text-[var(--color-ink-muted)] font-medium hover:text-[var(--color-ink)]',
                ].join(' ')}
              >
                {tab.label}
              </button>
            )
          })}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 sm:flex-initial sm:w-64">
            <MagnifyingGlass
              size={15}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--color-ink-muted)]"
            />
            <input
              type="text"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search #ID, customer, invoice..."
              aria-label="Search reminder records"
              className="w-full h-9 pl-9 pr-3 rounded-lg border border-[var(--color-border)] text-xs text-[var(--color-ink)] focus:outline-none focus:border-[var(--color-primary)]"
            />
          </div>

          {whatsappStatus?.provider === 'green_api' && onSyncDelivery && (
            <Button
              variant="secondary"
              size="sm"
              loading={syncingDelivery}
              onClick={onSyncDelivery}
              icon={<ArrowsClockwise size={15} weight="bold" />}
            >
              Sync Delivery
            </Button>
          )}

          <Button
            variant="primary"
            size="sm"
            disabled={approvedCount === 0}
            onClick={onDispatchAllApproved}
            icon={<PaperPlaneTilt size={15} weight="bold" />}
          >
            Dispatch All Approved ({approvedCount})
          </Button>
        </div>
      </Card>

      <Card className="overflow-hidden">
        {loading && reminders.length === 0 ? (
          <TableSkeleton rows={6} />
        ) : filtered.length === 0 ? (
          <div className="p-12 text-center space-y-2">
            <p className="text-sm font-semibold text-[var(--color-ink)]">
              No reminders in this status bucket
            </p>
            <p className="text-xs text-[var(--color-ink-muted)]">
              Create pending drafts from Due Queue or select another lifecycle status above.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[var(--color-border)]">
            {filtered.map((item) => (
              <div
                key={item.reminder_id}
                className="p-5 hover:bg-[var(--color-surface-subtle)]/35 transition-colors flex flex-col lg:flex-row lg:items-center justify-between gap-4"
              >
                <div className="space-y-2 min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-[var(--color-surface-subtle)] text-[var(--color-ink)] border border-[var(--color-border)]">
                      #{item.reminder_id}
                    </span>
                    <span className="font-semibold text-sm text-[var(--color-ink)]">
                      {item.customer_name}
                    </span>
                    <span className="font-mono text-xs text-[var(--color-ink-muted)]">
                      {formatPhoneDisplay(item.phone)}
                    </span>
                    <StatusBadge status={item.reminder_type} />
                    <StatusBadge status={resolveReminderDeliveryBadge(item)} />
                  </div>

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[var(--color-ink-muted)]">
                    <span className="font-mono text-[var(--color-ink-secondary)]">
                      {item.invoice_number}
                    </span>
                    <span>Due {formatShortDate(item.due_date)}</span>
                    <span className="font-mono font-semibold tabular-nums text-[var(--color-ink)]">
                      {formatPKR(item.amount)}
                    </span>
                    {item.sent_at && (
                      <span className="font-mono text-[11px]">
                        Sent {formatDateTime(item.sent_at)}
                      </span>
                    )}
                    {item.whatsapp_message_id && (
                      <span className="font-mono text-[11px] text-[var(--color-info-ink)]">
                        {item.whatsapp_message_id}
                      </span>
                    )}
                  </div>

                  {item.failure_reason && (
                    <p className="text-xs text-[var(--color-danger-ink)] bg-[var(--color-danger-soft)] border border-[var(--color-danger-border)] rounded-lg px-3 py-2 max-w-3xl">
                      {item.failure_reason}
                    </p>
                  )}

                  {item.message && (
                    <p className="text-xs text-[var(--color-ink-secondary)] bg-[var(--color-surface-subtle)]/75 border border-[var(--color-border)]/70 rounded-lg px-3 py-2 max-w-3xl">
                      {item.message}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {item.status === 'pending' && (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => onReviewReminder(item)}
                      icon={<ShieldCheck size={15} weight="bold" />}
                    >
                      Review & Approve
                    </Button>
                  )}

                  {item.status === 'failed' && (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => onReviewReminder(item)}
                      icon={<ShieldCheck size={15} weight="bold" />}
                    >
                      Re-approve Failed
                    </Button>
                  )}

                  {item.status === 'sent' &&
                    item.delivery_status !== 'delivered' &&
                    item.delivery_status !== 'read' && (
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => onReviewReminder(item)}
                        icon={<ShieldCheck size={15} weight="bold" />}
                      >
                        Retry Unconfirmed
                      </Button>
                    )}

                  {item.status === 'approved' && (
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() => onDispatchSingle(item)}
                      icon={<PaperPlaneTilt size={15} weight="bold" />}
                    >
                      Dry Run / Send #{item.reminder_id}
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  )
}
