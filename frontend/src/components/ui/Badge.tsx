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
  upcoming: 'emerald',
  approved: 'emerald',
  paid: 'emerald',
  delivered: 'emerald',
  read: 'emerald',
  mock_sent: 'neutral',
  rejected: 'neutral',
}

const TONE_CLASSES: Record<BadgeTone, string> = {
  danger:
    'bg-[var(--color-danger-soft)] text-[var(--color-danger-ink)] border-[var(--color-danger-border)]',
  warning:
    'bg-[var(--color-warning-soft)] text-[var(--color-warning-ink)] border-[var(--color-warning-border)]',
  emerald:
    'bg-[var(--color-primary-soft)] text-[var(--color-primary-ink)] border-emerald-200',
  info: 'bg-[var(--color-info-soft)] text-[var(--color-info-ink)] border-[var(--color-info-border)]',
  neutral:
    'bg-[var(--color-surface-subtle)] text-[var(--color-ink-secondary)] border-[var(--color-border)]',
}

const DOT_CLASSES: Record<BadgeTone, string> = {
  danger: 'bg-[var(--color-danger)]',
  warning: 'bg-[var(--color-warning)]',
  emerald: 'bg-[var(--color-primary)]',
  info: 'bg-[var(--color-info)]',
  neutral: 'bg-[var(--color-ink-muted)]',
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
  return (
    <span
      className={[
        'inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border',
        'text-xs font-medium whitespace-nowrap',
        TONE_CLASSES[tone],
      ].join(' ')}
    >
      <span className={['w-1.5 h-1.5 rounded-full shrink-0', DOT_CLASSES[tone]].join(' ')} />
      <span>{displayLabel}</span>
    </span>
  )
}
