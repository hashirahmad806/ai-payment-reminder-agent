import type { Subscription } from '../types/workspace'
import { formatWorkspaceDate } from './formatWorkspace'

export const SUBSCRIPTION_STATE: Record<Subscription['state'], { label: string; dot: string }> = {
  no_end_date: { label: 'No end date', dot: 'bg-[var(--color-ink-subtle)]' },
  active: { label: 'Paid', dot: 'bg-[var(--color-primary)]' },
  past_due: { label: 'Payment due', dot: 'bg-[var(--color-warning)]' },
  unpaid: { label: 'Stopped, unpaid', dot: 'bg-[var(--color-danger)]' },
  paused: { label: 'Paused', dot: 'bg-[var(--color-danger)]' },
}

export function subscriptionNote(plan: Subscription): string {
  if (plan.state === 'paused') return 'Paused by the website owner. Everything can be read, nothing can be changed.'
  if (!plan.paid_until) return 'No paid-until date is set, so nothing stops.'
  const until = formatWorkspaceDate(plan.paid_until)
  if (plan.state === 'unpaid') return `Paid until ${until}. Changes and sending are stopped until payment.`
  const stops = plan.stops_on ? formatWorkspaceDate(plan.stops_on) : ''
  return plan.state === 'past_due' ? `Payment was due ${until}. Sending stops on ${stops}.` : `Paid until ${until}.`
}
