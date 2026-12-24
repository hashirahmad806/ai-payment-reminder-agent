export function formatWorkspaceMoney(amount: number, currency = 'PKR'): string {
  const safe = Number.isFinite(amount) ? amount : 0
  return `${currency.toUpperCase()} ${safe.toLocaleString('en-PK', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })}`
}

export function formatWorkspaceDate(value: string | null | undefined): string {
  if (!value) return 'Unavailable'
  const parsed = new Date(value.includes('T') ? value : `${value}T00:00:00`)
  if (Number.isNaN(parsed.getTime())) return value
  return parsed.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
}

export function formatWorkspaceDateTime(value: string | null | undefined): string {
  if (!value) return 'Unavailable'
  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime())) return value
  return parsed.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function titleCase(value: string | null | undefined): string {
  if (!value) return 'Unavailable'
  return value
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, (char) => char.toUpperCase())
}

export function roleLabel(role: string | null | undefined): string {
  if (!role) return 'Unknown role'
  return titleCase(role)
}

export function deliveryLabel(reminder: {
  status: string
  delivery_status?: string | null
}): string {
  const status = (reminder.status || '').toLowerCase()
  const delivery = (reminder.delivery_status || '').toLowerCase()
  if (status === 'failed' || delivery === 'failed') return 'Failed'
  if (status === 'sent') {
    if (delivery === 'delivered') return 'Webhook delivered'
    if (delivery === 'read') return 'Read (provider signal)'
    if (delivery === 'sent') return 'API accepted'
    return 'Queued / unconfirmed'
  }
  if (status === 'approved') return 'Approved, not dispatched'
  if (status === 'pending') return 'Pending approval'
  if (status === 'rejected') return 'Rejected'
  if (status === 'mock_sent') return 'Mock sent (dry run)'
  return titleCase(status)
}

export function deliveryTone(reminder: {
  status: string
  delivery_status?: string | null
}): 'danger' | 'warning' | 'emerald' | 'info' | 'neutral' {
  const status = (reminder.status || '').toLowerCase()
  const delivery = (reminder.delivery_status || '').toLowerCase()
  if (status === 'failed' || delivery === 'failed') return 'danger'
  if (status === 'sent') {
    if (delivery === 'delivered' || delivery === 'read') return 'emerald'
    return 'info'
  }
  if (status === 'approved') return 'emerald'
  if (status === 'pending') return 'warning'
  return 'neutral'
}
