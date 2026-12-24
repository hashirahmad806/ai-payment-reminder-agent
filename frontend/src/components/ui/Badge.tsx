import { formatStatusLabel } from '../../lib/formatters'

type BadgeTone = 'danger' | 'warning' | 'emerald' | 'info' | 'neutral'

const STATUS_TONES: Record<string, BadgeTone> = {
  overdue: 'danger',
  failed: 'danger',
  blocked: 'danger',
  due_today: 'warning',
  pending: 'warning',
  accepted: 'warning',
  queued_unconfirmed: 'warning',
  sent_whatsapp: 'info',
  sent: 'info',
  upcoming: 'info',
  approved: 'emerald',
  paid: 'emerald',
  delivered: 'emerald',
  read: 'emerald',
  mock_sent: 'neutral',
  rejected: 'neutral',
}

interface StatusBadgeProps {
  status: string
  label?: string
}

const STATUS_LABELS: Record<string, string> = {
  accepted: 'Queued (Unconfirmed)',
  queued_unconfirmed: 'Queued (Unconfirmed)',
  sent_whatsapp: 'Sent to WhatsApp',
  sent: 'Sent to WhatsApp',
  blocked: 'Delivery Blocked',
  delivered: 'Delivered',
  read: 'Read',
}

export function StatusBadge({ status, label }: StatusBadgeProps) {
  const normalized = status.toLowerCase()
  const tone: BadgeTone = STATUS_TONES[normalized] || 'neutral'
  const displayLabel = label ?? STATUS_LABELS[normalized] ?? formatStatusLabel(normalized)
  return <span className={`status-pill status-${tone}`}>{displayLabel}</span>
}
