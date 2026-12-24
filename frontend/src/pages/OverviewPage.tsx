import {
  ArrowDownRight,
  ArrowRight,
  ArrowsDownUp,
  ArrowsClockwise,
  Bank,
  ChartLineUp,
  CheckCircle,
  Clock,
  Coins,
  MagnifyingGlass,
  Receipt,
  Wallet,
} from '@phosphor-icons/react'
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { formatPKR, formatShortDate } from '../lib/formatters'
import type { NavRoute, PaymentRecord, SummaryReportResponse } from '../types/api'
import { Card } from '../components/ui/Card'
import { SkeletonBlock, TableSkeleton } from '../components/ui/Skeleton'

interface OverviewPageProps {
  loading: boolean
  summary: SummaryReportResponse | null
  payments: PaymentRecord[]
  lastRefreshedAt: Date | null
  onNavigate: (route: NavRoute) => void
}

const PERIODS = ['7 days', '30 days', '90 days', '1 year'] as const

function KpiCard({
  label,
  value,
  detail,
  icon,
  tone = 'emerald',
  loading,
}: {
  label: string
  value: string | number
  detail: string
  icon: ReactNode
  tone?: 'emerald' | 'lime' | 'slate' | 'amber'
  loading: boolean
}) {
  const numericValue = typeof value === 'number'
  const [displayValue, setDisplayValue] = useState(numericValue ? 0 : value)
  const previousValue = useRef(numericValue ? 0 : value)
  useEffect(() => {
    if (!numericValue) {
      setDisplayValue(value)
      previousValue.current = value
      return
    }
    const target = value
    const start = typeof previousValue.current === 'number' ? previousValue.current : 0
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (reduceMotion) {
      setDisplayValue(target)
      previousValue.current = target
      return
    }
    let frame = 0
    const startedAt = performance.now()
    const animate = (now: number) => {
      const progress = Math.min(1, (now - startedAt) / 650)
      const eased = 1 - (1 - progress) ** 3
      setDisplayValue(start + (target - start) * eased)
      if (progress < 1) frame = requestAnimationFrame(animate)
      else previousValue.current = target
    }
    frame = requestAnimationFrame(animate)
    return () => cancelAnimationFrame(frame)
  }, [numericValue, value])
  const tones = {
    emerald: 'bg-emerald-50 text-emerald-700',
    lime: 'bg-lime-50 text-lime-700',
    slate: 'bg-slate-100 text-slate-700',
    amber: 'bg-amber-50 text-amber-700',
  }
  return (
    <Card className="p-5 sm:p-6 transition-transform duration-200 hover:-translate-y-0.5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-semibold text-[var(--color-ink-muted)]">{label}</p>
          {loading ? <SkeletonBlock className="mt-3 h-8 w-36" /> : (
            <p className="mt-2 text-2xl font-bold tracking-tight tabular-nums text-[var(--color-ink)]">{typeof displayValue === 'number' ? formatPKR(displayValue) : displayValue}</p>
          )}
        </div>
        <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${tones[tone]}`}>{icon}</span>
      </div>
      <p className="mt-4 text-[11px] leading-relaxed text-[var(--color-ink-muted)]">{detail}</p>
    </Card>
  )
}

export function OverviewPage({ loading, summary, payments, lastRefreshedAt, onNavigate }: OverviewPageProps) {
  const [period, setPeriod] = useState<(typeof PERIODS)[number]>('30 days')
  const [query, setQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [sortBy, setSortBy] = useState<'due_date' | 'amount' | 'borrower'>('due_date')
  const [sortDescending, setSortDescending] = useState(true)
  const [page, setPage] = useState(0)
  const pageSize = 8

  const totals = useMemo(() => payments.reduce((acc, payment) => {
    acc[payment.status] += payment.amount
    return acc
  }, { paid: 0, pending: 0, overdue: 0 }), [payments])
  const statusCounts = summary?.payments_by_status ?? {}
  const totalCount = summary?.total_payments ?? payments.length
  const counted = (statusCounts.paid ?? 0) + (statusCounts.pending ?? 0) + (statusCounts.overdue ?? 0)
  const distribution = [
    { label: 'Paid', count: statusCounts.paid ?? 0, color: 'bg-emerald-600', text: 'text-emerald-700' },
    { label: 'Pending', count: statusCounts.pending ?? 0, color: 'bg-lime-500', text: 'text-lime-700' },
    { label: 'Overdue', count: statusCounts.overdue ?? 0, color: 'bg-amber-500', text: 'text-amber-700' },
  ]
  const filteredPayments = useMemo(() => payments.filter((item) => {
    const matchesStatus = statusFilter === 'all' || item.status === statusFilter
    const haystack = `${item.customer_name ?? ''} ${item.invoice_number} ${item.payment_id}`.toLowerCase()
    return matchesStatus && haystack.includes(query.toLowerCase().trim())
  }).sort((a, b) => {
    const order = sortBy === 'amount'
      ? a.amount - b.amount
      : sortBy === 'borrower'
        ? (a.customer_name ?? '').localeCompare(b.customer_name ?? '')
        : a.due_date.localeCompare(b.due_date)
    return sortDescending ? -order : order
  }), [payments, query, statusFilter, sortBy, sortDescending])
  const pageCount = Math.max(1, Math.ceil(filteredPayments.length / pageSize))
  const visiblePayments = filteredPayments.slice(page * pageSize, (page + 1) * pageSize)
  const byDueDate = useMemo(() => {
    const grouped = new Map<string, number>()
    const periodDays: Record<(typeof PERIODS)[number], number> = { '7 days': 7, '30 days': 30, '90 days': 90, '1 year': 365 }
    const cutoff = new Date()
    cutoff.setDate(cutoff.getDate() - periodDays[period])
    for (const payment of payments) {
      if (new Date(`${payment.due_date}T00:00:00`) < cutoff) continue
      grouped.set(payment.due_date, (grouped.get(payment.due_date) ?? 0) + payment.amount)
    }
    return [...grouped.entries()].sort(([a], [b]) => a.localeCompare(b)).slice(-8)
  }, [payments, period])
  const maxDue = Math.max(1, ...byDueDate.map(([, amount]) => amount))

  return (
    <div className="space-y-6 animate-fade-up">
      <section className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-emerald-700">PayPulse · Finance overview</p>
          <h2 className="mt-1 text-2xl font-bold tracking-tight text-[var(--color-ink)] sm:text-3xl">Good to see you</h2>
          <p className="mt-1 text-sm text-[var(--color-ink-muted)]">A clear view of your receivables and payment activity.</p>
        </div>
        <div className="flex items-center gap-2 text-xs text-[var(--color-ink-muted)]">
          <span className="h-2 w-2 rounded-full bg-emerald-500" />
          {lastRefreshedAt ? `Updated ${lastRefreshedAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : 'Waiting for first data refresh'}
        </div>
      </section>

      <section aria-label="Receivables summary" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard label="Total receivables" value={summary?.total_outstanding_amount ?? 0} detail={`${totalCount.toLocaleString()} tracked payment records`} icon={<Coins size={20} weight="duotone" />} loading={loading && !summary} />
        <KpiCard label="Funding available" value="Unavailable" detail="Company funding balances are not provided by the current API." icon={<Wallet size={20} weight="duotone" />} tone="slate" loading={false} />
        <KpiCard label="Payments received" value={totals.paid} detail={`${(statusCounts.paid ?? 0).toLocaleString()} records marked paid`} icon={<CheckCircle size={20} weight="duotone" />} tone="lime" loading={loading && payments.length === 0} />
        <KpiCard label="Overdue receivables" value={totals.overdue} detail={`${(statusCounts.overdue ?? 0).toLocaleString()} overdue payment records`} icon={<ArrowDownRight size={20} weight="duotone" />} tone="amber" loading={loading && payments.length === 0} />
      </section>

      <section className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <Card className="p-5 sm:p-6 xl:col-span-8">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="flex items-center gap-2"><ChartLineUp size={19} className="text-emerald-700" /><h3 className="font-bold text-[var(--color-ink)]">Receivables schedule</h3></div>
              <p className="mt-1 text-xs text-[var(--color-ink-muted)]">Payment amounts grouped by recorded due date</p>
            </div>
            <div className="flex rounded-lg bg-slate-100 p-1" role="group" aria-label="Schedule period">
              {PERIODS.map((item) => <button key={item} onClick={() => setPeriod(item)} className={`rounded-md px-2.5 py-1.5 text-[11px] font-medium transition-colors ${period === item ? 'bg-white text-emerald-800 shadow-sm' : 'text-slate-500 hover:text-slate-800'}`}>{item}</button>)}
            </div>
          </div>
          {loading && payments.length === 0 ? <div className="mt-7 flex h-52 items-end gap-3">{Array.from({ length: 8 }, (_, i) => <SkeletonBlock key={i} className="flex-1" style={{ height: `${35 + (i % 4) * 13}%` } as CSSProperties} />)}</div> : byDueDate.length === 0 ? (
            <div className="mt-6 grid min-h-52 place-items-center rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-6 text-center"><div><Receipt size={28} className="mx-auto text-slate-400" /><p className="mt-2 text-sm font-semibold text-slate-700">No payment history yet</p><p className="mt-1 text-xs text-slate-500">Due date totals will appear when payment records are available.</p></div></div>
          ) : (
            <div className="mt-7">
              <div className="flex h-52 items-end gap-2 border-b border-slate-100 px-1 sm:gap-4">
                {byDueDate.map(([date, amount]) => <div key={date} className="group flex h-full min-w-0 flex-1 flex-col justify-end"><div className="relative flex flex-1 items-end"><div title={formatPKR(amount)} className="w-full rounded-t-md bg-gradient-to-t from-emerald-700 to-emerald-400 transition-all duration-500 group-hover:from-emerald-800 group-hover:to-lime-400" style={{ height: `${Math.max(5, (amount / maxDue) * 100)}%` }} /></div><span className="truncate py-2 text-center text-[10px] text-slate-500">{formatShortDate(date).replace(/,? \d{4}$/, '')}</span></div>)}
              </div>
              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500"><span>Amounts reflect current payment records, not a funding forecast.</span><span className="font-semibold text-slate-700">{byDueDate.length} due dates shown</span></div>
            </div>
          )}
        </Card>

        <Card className="p-5 sm:p-6 xl:col-span-4">
          <div className="flex items-center justify-between"><div><h3 className="font-bold text-[var(--color-ink)]">Payment distribution</h3><p className="mt-1 text-xs text-[var(--color-ink-muted)]">Current record status</p></div><Receipt size={20} className="text-emerald-700" /></div>
          {loading && !summary ? <div className="mt-5 space-y-3">{[1, 2, 3].map((i) => <SkeletonBlock key={i} className="h-10 w-full" />)}</div> : counted === 0 ? <p className="mt-6 rounded-xl bg-slate-50 p-5 text-center text-xs text-slate-500">No payment status records to display.</p> : <>
            <div className="mx-auto my-6 grid h-40 w-40 place-items-center rounded-full" style={{ background: `conic-gradient(#059669 0 ${(distribution[0].count / counted) * 100}%, #84cc16 ${(distribution[0].count / counted) * 100}% ${((distribution[0].count + distribution[1].count) / counted) * 100}%, #f59e0b ${((distribution[0].count + distribution[1].count) / counted) * 100}% 100%)` }}><div className="grid h-28 w-28 place-content-center rounded-full bg-white text-center"><span className="text-2xl font-bold tabular-nums">{counted}</span><span className="text-[10px] text-slate-500">payments</span></div></div>
            <div className="space-y-3">{distribution.map((item) => <div key={item.label} className="flex items-center justify-between text-xs"><span className="flex items-center gap-2 text-slate-600"><span className={`h-2.5 w-2.5 rounded-full ${item.color}`} />{item.label}</span><span className="font-semibold tabular-nums text-slate-800">{item.count} <span className="ml-1 text-slate-400">{counted ? `${Math.round((item.count / counted) * 100)}%` : '0%'}</span></span></div>)}</div>
          </>}
          <div className="mt-5 rounded-xl border border-emerald-100 bg-emerald-50/70 p-3.5"><div className="flex gap-2.5"><Bank size={18} className="mt-0.5 shrink-0 text-emerald-700" /><div><p className="text-xs font-semibold text-emerald-900">Company funding wallet</p><p className="mt-1 text-[11px] leading-relaxed text-emerald-800/80">Funding balance and disbursements are not exposed by the connected backend.</p></div></div></div>
        </Card>
      </section>

      <Card className="overflow-hidden">
        <div className="flex flex-col gap-4 border-b border-[var(--color-border)] px-5 py-5 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div><div className="flex items-center gap-2"><Clock size={18} className="text-emerald-700" /><h3 className="font-bold text-[var(--color-ink)]">Recent payment activity</h3></div><p className="mt-1 text-xs text-[var(--color-ink-muted)]">Live records returned by your authenticated workspace API</p></div>
          <button type="button" onClick={() => onNavigate('customers')} className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-800 hover:text-emerald-950">All payments <ArrowRight size={14} /></button>
        </div>
        <div className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:px-6">
          <label className="relative min-w-0 flex-1"><MagnifyingGlass size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><input value={query} onChange={(event) => { setQuery(event.target.value); setPage(0) }} placeholder="Search borrower, invoice or payment ID" className="h-10 w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 text-xs outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100" /></label>
          <select aria-label="Filter payment status" value={statusFilter} onChange={(event) => { setStatusFilter(event.target.value); setPage(0) }} className="h-10 rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-700 outline-none focus:border-emerald-500"><option value="all">All statuses</option><option value="paid">Paid</option><option value="pending">Pending</option><option value="overdue">Overdue</option></select>
          <label className="flex h-10 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-600"><ArrowsDownUp size={14} /><span className="sr-only">Sort payments by</span><select aria-label="Sort payments by" value={sortBy} onChange={(event) => setSortBy(event.target.value as typeof sortBy)} className="bg-transparent outline-none"><option value="due_date">Due date</option><option value="amount">Amount</option><option value="borrower">Borrower</option></select><button type="button" aria-label={sortDescending ? 'Sort ascending' : 'Sort descending'} onClick={() => setSortDescending((value) => !value)} className="rounded px-1 text-emerald-700 hover:bg-emerald-50">{sortDescending ? '↓' : '↑'}</button></label>
        </div>
        {loading && payments.length === 0 ? <TableSkeleton rows={5} /> : filteredPayments.length === 0 ? <div className="px-6 py-14 text-center"><Receipt size={26} className="mx-auto text-slate-300" /><p className="mt-2 text-sm font-semibold text-slate-700">No matching payment records</p><p className="mt-1 text-xs text-slate-500">Try another search or status filter.</p></div> : <div className="overflow-x-auto"><table className="w-full min-w-[680px] text-left"><thead><tr className="border-y border-slate-100 bg-slate-50/80 text-[10px] font-semibold uppercase tracking-wider text-slate-500"><th className="px-6 py-3">Due date</th><th className="px-4 py-3">Borrower</th><th className="px-4 py-3">Invoice</th><th className="px-4 py-3">Type</th><th className="px-4 py-3 text-right">Amount</th><th className="px-6 py-3">Status</th></tr></thead><tbody className="divide-y divide-slate-100">{visiblePayments.map((payment) => <tr key={payment.payment_id} className="transition-colors hover:bg-emerald-50/40"><td className="whitespace-nowrap px-6 py-3.5 text-xs text-slate-600">{formatShortDate(payment.due_date)}</td><td className="px-4 py-3.5"><div className="text-xs font-semibold text-slate-800">{payment.customer_name || 'Customer record'}</div><div className="mt-0.5 font-mono text-[10px] text-slate-400">{payment.payment_id}</div></td><td className="px-4 py-3.5 font-mono text-xs text-slate-600">{payment.invoice_number}</td><td className="px-4 py-3.5 text-xs text-slate-600">{payment.status === 'paid' ? 'Repayment' : 'Receivable'}</td><td className="whitespace-nowrap px-4 py-3.5 text-right font-mono text-xs font-semibold tabular-nums text-slate-800">{formatPKR(payment.amount)}</td><td className="px-6 py-3.5"><span className={`inline-flex items-center rounded-full px-2.5 py-1 text-[10px] font-semibold capitalize ${payment.status === 'paid' ? 'bg-emerald-50 text-emerald-700' : payment.status === 'overdue' ? 'bg-amber-50 text-amber-700' : 'bg-lime-50 text-lime-800'}`}>{payment.status}</span></td></tr>)}</tbody></table></div>}
        {filteredPayments.length > pageSize && <div className="flex items-center justify-between border-t border-slate-100 px-6 py-3 text-xs text-slate-500"><span>Showing {page * pageSize + 1}–{Math.min((page + 1) * pageSize, filteredPayments.length)} of {filteredPayments.length}</span><div className="flex items-center gap-2"><button disabled={page === 0} onClick={() => setPage((current) => current - 1)} className="rounded-md border border-slate-200 px-3 py-1.5 disabled:opacity-40">Previous</button><button disabled={page >= pageCount - 1} onClick={() => setPage((current) => current + 1)} className="rounded-md border border-slate-200 px-3 py-1.5 disabled:opacity-40">Next</button></div></div>}
      </Card>

      <div className="flex items-start gap-2 rounded-xl border border-slate-200 bg-white/70 px-4 py-3 text-[11px] leading-relaxed text-slate-500"><ArrowsClockwise size={15} className="mt-0.5 shrink-0" /><span>Figures update from authenticated API responses on refresh. Loan applications, approvals, funding balances, borrower risk, and historical cash flow are not currently available from this backend.</span></div>
    </div>
  )
}
