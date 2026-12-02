import { MagnifyingGlass, PlusCircle } from '@phosphor-icons/react'
import { useEffect, useMemo, useState } from 'react'
import { apiClient } from '../lib/api'
import { formatPhoneDisplay, formatPKR, formatShortDate } from '../lib/formatters'
import type { ConnectionSettings, DuePaymentItem } from '../types/api'
import { StatusBadge } from '../components/ui/Badge'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { TableSkeleton } from '../components/ui/Skeleton'

type DueFilter = 'all' | 'overdue' | 'due_today' | 'upcoming'

interface DueQueuePageProps {
  settings: ConnectionSettings
  refreshNonce: number
  creatingDrafts: boolean
  onCreateDrafts: (upcomingDays?: number) => void
  onError: (err: unknown) => void
}

export function DueQueuePage({
  settings,
  refreshNonce,
  creatingDrafts,
  onCreateDrafts,
  onError,
}: DueQueuePageProps) {
  const [filterType, setFilterType] = useState<DueFilter>('all')
  const [upcomingDays, setUpcomingDays] = useState(3)
  const [search, setSearch] = useState('')
  const [items, setItems] = useState<DuePaymentItem[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true
    apiClient
      .getDuePayments(settings, filterType, upcomingDays)
      .then((response) => {
        if (active) {
          setItems(response.eligible_payments)
        }
      })
      .catch((err) => {
        if (active) {
          onError(err)
        }
      })
      .finally(() => {
        if (active) {
          setLoading(false)
        }
      })
    return () => {
      active = false
    }
  }, [settings, filterType, upcomingDays, refreshNonce, onError])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return items
    return items.filter(
      (item) =>
        item.customer_name.toLowerCase().includes(q) ||
        item.invoice_number.toLowerCase().includes(q) ||
        item.phone.includes(q) ||
        item.customer_id.toLowerCase().includes(q),
    )
  }, [items, search])

  const filters: { id: DueFilter; label: string }[] = [
    { id: 'all', label: 'All Eligible' },
    { id: 'overdue', label: 'Overdue' },
    { id: 'due_today', label: 'Due Today' },
    { id: 'upcoming', label: 'Upcoming' },
  ]

  return (
    <div className="space-y-5 animate-fade-up">
      <Card className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 bg-[var(--color-surface-subtle)] p-1 rounded-lg">
            {filters.map((tab) => {
              const active = filterType === tab.id
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilterType(tab.id)}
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

          <div className="flex items-center gap-2 text-xs">
            <label htmlFor="upcoming-days-select" className="text-[var(--color-ink-muted)] font-medium">
              Upcoming Window:
            </label>
            <select
              id="upcoming-days-select"
              value={upcomingDays}
              onChange={(event) => setUpcomingDays(Number(event.target.value))}
              className="h-8.5 px-2.5 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] font-mono text-xs font-semibold text-[var(--color-ink)]"
            >
              <option value={1}>1 day</option>
              <option value={3}>3 days</option>
              <option value={7}>7 days</option>
              <option value={14}>14 days</option>
              <option value={30}>30 days</option>
            </select>
          </div>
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
              placeholder="Search customer, invoice..."
              aria-label="Filter due payments"
              className="w-full h-9 pl-9 pr-3 rounded-lg border border-[var(--color-border)] text-xs text-[var(--color-ink)] focus:outline-none focus:border-[var(--color-primary)]"
            />
          </div>

          <Button
            variant="primary"
            size="sm"
            loading={creatingDrafts}
            onClick={() => onCreateDrafts(upcomingDays)}
            icon={<PlusCircle size={15} weight="bold" />}
          >
            Create Drafts ({upcomingDays}d)
          </Button>
        </div>
      </Card>

      <Card className="overflow-hidden">
        {loading ? (
          <TableSkeleton rows={6} />
        ) : filtered.length === 0 ? (
          <div className="p-12 text-center space-y-2">
            <p className="text-sm font-semibold text-[var(--color-ink)]">
              No unpaid payments match your filters
            </p>
            <p className="text-xs text-[var(--color-ink-muted)]">
              Increase the upcoming day window or switch back to All Eligible.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[var(--color-surface-subtle)]/60 text-[11px] font-semibold uppercase tracking-wider text-[var(--color-ink-muted)] border-b border-[var(--color-border)]">
                  <th className="py-3 px-6">Payment / Invoice</th>
                  <th className="py-3 px-4">Customer</th>
                  <th className="py-3 px-4">WhatsApp Phone</th>
                  <th className="py-3 px-4">Due Date</th>
                  <th className="py-3 px-4 text-right">Amount</th>
                  <th className="py-3 px-6">Classification</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border)] text-sm">
                {filtered.map((item) => (
                  <tr
                    key={`${item.payment_id}-${item.reminder_type}`}
                    className="hover:bg-[var(--color-surface-subtle)]/40 transition-colors"
                  >
                    <td className="py-3.5 px-6">
                      <div className="flex flex-col">
                        <span className="font-mono text-xs font-semibold text-[var(--color-ink)]">
                          {item.invoice_number}
                        </span>
                        <span className="text-[11px] font-mono text-[var(--color-ink-muted)]">
                          {item.payment_id}
                        </span>
                      </div>
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="flex flex-col">
                        <span className="font-semibold text-[var(--color-ink)]">
                          {item.customer_name}
                        </span>
                        <span className="text-[11px] font-mono text-[var(--color-ink-muted)]">
                          {item.customer_id}
                        </span>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 font-mono text-xs text-[var(--color-ink-secondary)]">
                      {formatPhoneDisplay(item.phone)}
                    </td>
                    <td className="py-3.5 px-4 text-xs text-[var(--color-ink-secondary)]">
                      {formatShortDate(item.due_date)}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono font-semibold tabular-nums text-[var(--color-ink)]">
                      {formatPKR(item.amount)}
                    </td>
                    <td className="py-3.5 px-6">
                      <StatusBadge status={item.reminder_type} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  )
}
