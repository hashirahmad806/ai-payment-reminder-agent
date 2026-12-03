import { ShieldCheck, WarningCircle } from '@phosphor-icons/react'
import { useState } from 'react'
import { formatPhoneDisplay, formatPKR, formatShortDate, resolveReminderDeliveryBadge } from '../lib/formatters'
import type { ReminderHistoryItem } from '../types/api'
import { StatusBadge } from './ui/Badge'
import { Button } from './ui/Button'
import { Modal } from './ui/Modal'

interface ApprovalModalProps {
  reminder: ReminderHistoryItem | null
  submitting: boolean
  error: string | null
  onClose: () => void
  onSubmit: (payload: {
    reminderId: number
    decision: 'approved' | 'rejected'
    reviewer_confirmed: boolean
    allow_retry_failed: boolean
    allow_retry_unconfirmed: boolean
  }) => void
}

function ApprovalForm({
  reminder,
  submitting,
  error,
  onClose,
  onSubmit,
}: Omit<ApprovalModalProps, 'reminder'> & { reminder: ReminderHistoryItem }) {
  const isFailed = reminder.status === 'failed'
  const isUnconfirmedSent =
    reminder.status === 'sent' &&
    reminder.delivery_status !== 'delivered' &&
    reminder.delivery_status !== 'read'
  const requiresRetryToggle = isFailed || isUnconfirmedSent
  const [confirmed, setConfirmed] = useState(false)
  const [allowRetry, setAllowRetry] = useState(requiresRetryToggle)

  const canProceed = confirmed && (!requiresRetryToggle || allowRetry)

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 p-4 rounded-xl bg-[var(--color-surface-subtle)] border border-[var(--color-border)] text-xs">
        <div>
          <span className="text-[var(--color-ink-muted)] block">Customer</span>
          <span className="font-semibold text-[var(--color-ink)] mt-0.5 block">
            {reminder.customer_name}
          </span>
        </div>
        <div>
          <span className="text-[var(--color-ink-muted)] block">WhatsApp Number</span>
          <span className="font-mono font-medium text-[var(--color-ink)] mt-0.5 block">
            {formatPhoneDisplay(reminder.phone)}
          </span>
        </div>
        <div>
          <span className="text-[var(--color-ink-muted)] block">Invoice & Due Date</span>
          <span className="font-mono text-[var(--color-ink)] mt-0.5 block">
            {reminder.invoice_number} · {formatShortDate(reminder.due_date)}
          </span>
        </div>
        <div>
          <span className="text-[var(--color-ink-muted)] block">Amount & Status</span>
          <div className="flex items-center gap-2 mt-0.5">
            <span className="font-mono font-semibold tabular-nums text-[var(--color-ink)]">
              {formatPKR(reminder.amount)}
            </span>
            <StatusBadge status={resolveReminderDeliveryBadge(reminder)} />
          </div>
        </div>
      </div>

      <div className="space-y-1.5">
        <span className="text-xs font-semibold text-[var(--color-ink)] block">
          WhatsApp Message Draft Preview
        </span>
        <div className="p-3.5 rounded-xl bg-emerald-50/50 border border-emerald-200/80 text-sm text-[var(--color-ink)] leading-relaxed">
          {reminder.message || 'No draft preview available.'}
        </div>
      </div>

      {requiresRetryToggle && (
        <div className="p-3.5 rounded-xl bg-[var(--color-warning-soft)] border border-[var(--color-warning-border)] space-y-2">
          <div className="flex items-start gap-2 text-xs text-[var(--color-warning-ink)]">
            <WarningCircle size={16} weight="fill" className="shrink-0 mt-0.5" />
            <span>
              {isFailed
                ? 'This reminder is marked failed. Re-approving unlocks it for another WhatsApp delivery attempt (allow_retry_failed=true).'
                : 'This reminder was queued with Meta API but never confirmed delivered. Re-approving unlocks a fresh retry (allow_retry_unconfirmed=true).'}
            </span>
          </div>
          <label className="flex items-center gap-2 text-xs font-medium text-[var(--color-ink)] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={allowRetry}
              onChange={(event) => setAllowRetry(event.target.checked)}
              className="w-4 h-4 accent-[var(--color-primary)] rounded"
            />
            <span>Explicitly enable retry for this reminder</span>
          </label>
        </div>
      )}

      <label className="flex items-start gap-2.5 p-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] cursor-pointer select-none">
        <input
          type="checkbox"
          checked={confirmed}
          onChange={(event) => setConfirmed(event.target.checked)}
          className="w-4 h-4 mt-0.5 accent-[var(--color-primary)] rounded shrink-0"
        />
        <span className="text-xs text-[var(--color-ink-secondary)] leading-relaxed">
          I confirm (reviewer_confirmed=true) that the recipient number, invoice amount, and polite reminder wording above are verified.
        </span>
      </label>

      {error && (
        <div className="p-3 rounded-lg bg-[var(--color-danger-soft)] border border-[var(--color-danger-border)] text-xs text-[var(--color-danger-ink)]">
          {error}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2 border-t border-[var(--color-border)]">
        <Button variant="ghost" onClick={onClose} disabled={submitting}>
          Cancel
        </Button>
        <Button
          variant="danger"
          disabled={!canProceed}
          loading={submitting}
          onClick={() =>
            onSubmit({
              reminderId: reminder.reminder_id,
              decision: 'rejected',
              reviewer_confirmed: confirmed,
              allow_retry_failed: isFailed ? allowRetry : false,
              allow_retry_unconfirmed: isUnconfirmedSent ? allowRetry : false,
            })
          }
        >
          Reject Reminder
        </Button>
        <Button
          variant="primary"
          disabled={!canProceed}
          loading={submitting}
          icon={<ShieldCheck size={16} weight="bold" />}
          onClick={() =>
            onSubmit({
              reminderId: reminder.reminder_id,
              decision: 'approved',
              reviewer_confirmed: confirmed,
              allow_retry_failed: isFailed ? allowRetry : false,
              allow_retry_unconfirmed: isUnconfirmedSent ? allowRetry : false,
            })
          }
        >
          Confirm & Approve
        </Button>
      </div>
    </div>
  )
}

export function ApprovalModal({
  reminder,
  submitting,
  error,
  onClose,
  onSubmit,
}: ApprovalModalProps) {
  return (
    <Modal
      open={Boolean(reminder)}
      onClose={onClose}
      title={
        reminder
          ? `Human Approval Gate — Reminder #${reminder.reminder_id}`
          : 'Human Approval Gate'
      }
      subtitle="Mandatory verification before any WhatsApp message can enter the dispatch queue."
    >
      {reminder && (
        <ApprovalForm
          key={`${reminder.reminder_id}-${reminder.status}`}
          reminder={reminder}
          submitting={submitting}
          error={error}
          onClose={onClose}
          onSubmit={onSubmit}
        />
      )}
    </Modal>
  )
}
