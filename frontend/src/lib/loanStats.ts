import type { WorkspacePayment } from '../types/workspace'

const DAY_MS = 86_400_000
export const WEEKS_AHEAD = 6

export interface Amount {
  total: number
  count: number
}

export interface LoanStats {
  open: Amount
  late: Amount
  thisWeek: Amount
  collected: number
  /** Unpaid money by how late it is, the least late first. */
  ages: (Amount & { label: string; late: boolean })[]
  /** Unpaid money falling due, in seven-day steps from today. */
  weeks: (Amount & { start: string; end: string })[]
  /** Loans kept in another currency, which cannot be added to these totals. */
  otherCurrency: number
}

const dayNumber = (date: string) => Math.round(Date.parse(`${date}T00:00:00Z`) / DAY_MS)
const dateOf = (day: number) => new Date(day * DAY_MS).toISOString().slice(0, 10)

export function loanStats(payments: WorkspacePayment[], currency: string, today: string): LoanStats {
  const empty = () => ({ total: 0, count: 0 })
  const add = (into: Amount, amount: number) => {
    into.total += amount
    into.count += 1
  }
  const now = dayNumber(today)
  const stats: LoanStats = {
    open: empty(),
    late: empty(),
    thisWeek: empty(),
    collected: 0,
    ages: [
      { label: 'Not due yet', late: false, ...empty() },
      { label: '1 to 7 days late', late: true, ...empty() },
      { label: '8 to 30 days late', late: true, ...empty() },
      { label: 'Over 30 days late', late: true, ...empty() },
    ],
    weeks: Array.from({ length: WEEKS_AHEAD }, (_, week) => ({
      start: dateOf(now + week * 7),
      end: dateOf(now + week * 7 + 6),
      ...empty(),
    })),
    otherCurrency: 0,
  }

  for (const payment of payments) {
    if (payment.currency !== currency) {
      stats.otherCurrency += 1
      continue
    }
    if (payment.status === 'paid') {
      stats.collected += payment.amount
      continue
    }
    const daysLate = now - dayNumber(payment.due_date)
    add(stats.open, payment.amount)
    add(stats.ages[daysLate <= 0 ? 0 : daysLate <= 7 ? 1 : daysLate <= 30 ? 2 : 3], payment.amount)
    if (daysLate > 0) {
      add(stats.late, payment.amount)
      continue
    }
    if (daysLate > -7) add(stats.thisWeek, payment.amount)
    const week = Math.floor(-daysLate / 7)
    if (week < WEEKS_AHEAD) add(stats.weeks[week], payment.amount)
  }
  return stats
}

/** Today in the visitor's own time zone, as the server writes dates. */
export function localToday(now = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
}
