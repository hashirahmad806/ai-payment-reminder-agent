import { describe, expect, it } from 'vitest'
import { deliveryLabel, deliveryTone, formatWorkspaceDate, formatWorkspaceMoney, titleCase } from './formatWorkspace'

describe('money and dates', () => {
  it('groups thousands, keeps paisa, and never shows NaN', () => {
    expect(formatWorkspaceMoney(401500)).toBe('PKR 401,500')
    expect(formatWorkspaceMoney(1200.5, 'usd')).toBe('USD 1,200.5')
    expect(formatWorkspaceMoney(Number.NaN)).toBe('PKR 0')
  })

  it('keeps a due date on its own day in every time zone', () => {
    expect(formatWorkspaceDate('2026-12-01')).toBe('Dec 1, 2026')
    expect(formatWorkspaceDate(null)).toBe('Unavailable')
    expect(formatWorkspaceDate('soon')).toBe('soon')
  })

  it('makes stored codes readable', () => {
    expect(titleCase('green_api')).toBe('Green Api')
  })
})

describe('delivery status', () => {
  it.each([
    [{ status: 'sent', delivery_status: null }, 'Queued / unconfirmed', 'info'],
    [{ status: 'sent', delivery_status: 'sent' }, 'API accepted', 'info'],
    [{ status: 'sent', delivery_status: 'delivered' }, 'Webhook delivered', 'emerald'],
    [{ status: 'sent', delivery_status: 'failed' }, 'Failed', 'danger'],
    [{ status: 'approved' }, 'Approved, not dispatched', 'emerald'],
    [{ status: 'pending' }, 'Pending approval', 'warning'],
  ])('never overstates %o', (reminder, label, tone) => {
    expect(deliveryLabel(reminder)).toBe(label)
    expect(deliveryTone(reminder)).toBe(tone)
  })
})
