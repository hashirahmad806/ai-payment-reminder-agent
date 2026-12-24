export function formatCurrency(amount: number): string {
  return Number(amount || 0).toLocaleString('en-PK', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })
}

export function formatPKR(amount: number): string {
  return `PKR ${formatCurrency(amount)}`
}

export function formatPhoneDisplay(raw: string): string {
  const digits = String(raw || '').replace(/\D+/g, '')
  if (digits.startsWith('92') && digits.length === 12) {
    return `+92 ${digits.slice(2, 5)} ${digits.slice(5, 9)} ${digits.slice(9)}`
  }
  if (digits.startsWith('03') && digits.length === 11) {
    return `+92 ${digits.slice(1, 4)} ${digits.slice(4, 8)} ${digits.slice(8)}`
  }
  return raw || '—'
}

export function formatShortDate(isoDate: string | null | undefined): string {
  if (!isoDate) return '—'
  const parsed = new Date(isoDate.includes('T') ? isoDate : `${isoDate}T00:00:00`)
  if (Number.isNaN(parsed.getTime())) return isoDate
  return parsed.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
}

export function formatDate(isoDate: string): string {
  return formatShortDate(isoDate)
}

export function formatDateTime(isoDate: string | null | undefined): string {
  if (!isoDate) return '—'
  const parsed = new Date(isoDate)
  if (Number.isNaN(parsed.getTime())) return isoDate
  return parsed.toLocaleString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
}

export function formatStatusLabel(value: string): string {
  return value.replace(/_/g, ' ').replace(/\b\w/g, (char) => char.toUpperCase())
}

export function resolveReminderDeliveryBadge(item: {
  status: string
  delivery_status?: string | null
  whatsapp_message_id?: string | null
  failure_reason?: string | null
}): string {
  const status = (item.status || '').toLowerCase()
  const delivery = (item.delivery_status || '').toLowerCase()
  if (delivery === 'blocked') return 'blocked'
  if (status === 'failed' || delivery === 'failed') return 'failed'
  if (status === 'sent') {
    if (delivery === 'delivered') return 'delivered'
    if (delivery === 'read') return 'read'
    if (delivery === 'sent') return 'sent_whatsapp'
    return 'queued_unconfirmed'
  }
  return status
}

export function formatTableCurrency(amount: number): string {
  return formatPKR(amount)
}

export function formatPhone(phone: string): string {
  return formatPhoneDisplay(phone)
}
