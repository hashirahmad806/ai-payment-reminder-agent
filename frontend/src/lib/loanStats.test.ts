import { expect, it } from 'vitest'
import { loanStats } from './loanStats'
import type { WorkspacePayment } from '../types/workspace'

const loan = (amount: number, due_date: string, status = 'pending', currency = 'PKR') =>
  ({ amount, due_date, status, currency }) as WorkspacePayment

const stats = loanStats(
  [
    loan(1, '2026-12-24'),
    loan(2, '2026-12-23'),
    loan(4, '2026-12-17'),
    loan(8, '2026-12-16'),
    loan(16, '2026-11-24'),
    loan(32, '2026-11-23'),
    loan(64, '2026-12-31'),
    loan(128, '2027-02-03'),
    loan(256, '2027-02-04'),
    loan(512, '2026-01-01', 'paid'),
    loan(999, '2026-12-25', 'pending', 'USD'),
  ],
  'PKR',
  '2026-12-24',
)

it('sorts unpaid money by how late it is, at the edges of each group', () => {
  expect(stats.ages.map((age) => age.total)).toEqual([1 + 64 + 128 + 256, 2 + 4, 8 + 16, 32])
  expect(stats.late).toEqual({ total: 62, count: 5 })
})

it('counts what falls due in each of the next six weeks, and nothing later', () => {
  expect(stats.weeks.map((week) => week.total)).toEqual([1, 64, 0, 0, 0, 128])
  expect(stats.weeks[0]).toMatchObject({ start: '2026-12-24', end: '2026-12-30' })
  expect(stats.thisWeek.total).toBe(1)
})

it('keeps paid money and other currencies out of what is owed', () => {
  expect(stats.open.total).toBe(511)
  expect(stats.collected).toBe(512)
  expect(stats.otherCurrency).toBe(1)
})
