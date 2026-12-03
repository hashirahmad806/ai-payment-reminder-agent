import {
  CheckCircle,
  Eye,
  PaperPlaneTilt,
  ShieldCheck,
  WarningCircle,
} from '@phosphor-icons/react'
import { useState } from 'react'
import { formatPhoneDisplay, formatPKR } from '../lib/formatters'
import type { DispatchSummaryResponse, ReminderHistoryItem } from '../types/api'
import { StatusBadge } from './ui/Badge'
import { Button } from './ui/Button'
import { Modal } from './ui/Modal'

interface DispatchModalProps {
  open: boolean
  targetReminder: ReminderHistoryItem | null
  approvedCount: number
  submitting: boolean
  result: DispatchSummaryResponse | null
  error: string | null
  onClose: () => void
  onRetryFailedApproval?: (reminder: ReminderHistoryItem) => void
  onDispatch: (payload: {
    dry_run: boolean
    reminder_id: number | null
    template_name: string | null
    language_code: string
  }) => void
}

function DispatchForm({
  targetReminder,
  approvedCount,
  submitting,
  result,
  error,
  onClose,
  onRetryFailedApproval,
  onDispatch,
}: Omit<DispatchModalProps, 'open'>) {
  const [dryRun, setDryRun] = useState(true)
  const [useTemplate, setUseTemplate] = useState(false)
  const [templateName, setTemplateName] = useState('')
  const [languageCode, setLanguageCode] = useState('en_US')

  const isTargetApproved = targetReminder ? targetReminder.status === 'approved' : approvedCount > 0
  const isTargetFailed = targetReminder?.status === 'failed'
  const isTargetSent = targetReminder?.status === 'sent'

  return (
    <div className="space-y-4">
      {targetReminder ? (
        <div className="p-3.5 rounded-xl bg-[var(--color-surface-subtle)] border border-[var(--color-border)] flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <p className="font-semibold text-[var(--color-ink)]">
                {targetReminder.customer_name}
              </p>
              <StatusBadge status={targetReminder.status} />
            </div>
            <p className="font-mono text-[var(--color-ink-muted)]">
              {formatPhoneDisplay(targetReminder.phone)} · {targetReminder.invoice_number}
            </p>
          </div>
          <span className="font-mono font-bold text-sm tabular-nums text-[var(--color-ink)]">
            {formatPKR(targetReminder.amount)}
          </span>
        </div>
      ) : (
        <div className="p-3.5 rounded-xl bg-[var(--color-surface-subtle)] border border-[var(--color-border)] text-xs text-[var(--color-ink-secondary)]">
          Targeting all <strong>{approvedCount}</strong> reminders currently in{' '}
          <code className="font-mono font-semibold">approved</code> status.
        </div>
      )}

      <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-[var(--color-surface-subtle)] border border-[var(--color-border)]">
        <button
          type="button"
          onClick={() => setDryRun(true)}
          className={[
            'flex items-center justify-center gap-2 py-2 px-3 rounded-lg text-xs font-semibold transition-all',
            dryRun
              ? 'bg-[var(--color-surface)] text-[var(--color-ink)] shadow-xs'
              : 'text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]',
          ].join(' ')}
        >
          <Eye size={15} weight="bold" />
          <span>Dry-Run Preview</span>
        </button>
        <button
          type="button"
          onClick={() => setDryRun(false)}
          className={[
            'flex items-center justify-center gap-2 py-2 px-3 rounded-lg text-xs font-semibold transition-all',
            !dryRun
              ? 'bg-[var(--color-primary)] text-white shadow-xs'
              : 'text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]',
          ].join(' ')}
        >
          <PaperPlaneTilt size={15} weight="bold" />
          <span>Live WhatsApp Send</span>
        </button>
      </div>

      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-[var(--color-ink)]">
            WhatsApp Message Format
          </span>
          <div className="flex items-center gap-1 bg-[var(--color-surface-subtle)] p-0.5 rounded-lg border border-[var(--color-border)]">
            <button
              type="button"
              onClick={() => setUseTemplate(false)}
              className={[
                'px-2.5 py-1 rounded-md text-[11px] font-medium transition-all',
                !useTemplate
                  ? 'bg-[var(--color-surface)] text-[var(--color-ink)] font-semibold shadow-xs'
                  : 'text-[var(--color-ink-muted)]',
              ].join(' ')}
            >
              Reminder Text
            </button>
            <button
              type="button"
              onClick={() => {
                setUseTemplate(true)
                if (!templateName) setTemplateName('hello_world')
              }}
              className={[
                'px-2.5 py-1 rounded-md text-[11px] font-medium transition-all',
                useTemplate
                  ? 'bg-[var(--color-surface)] text-[var(--color-ink)] font-semibold shadow-xs'
                  : 'text-[var(--color-ink-muted)]',
              ].join(' ')}
            >
              Meta Template
            </button>
          </div>
        </div>

        {useTemplate && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 rounded-xl bg-[var(--color-surface-subtle)]/70 border border-[var(--color-border)]">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="dispatch-template"
                  className="text-xs font-semibold text-[var(--color-ink)]"
                >
                  Meta Template Name
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setTemplateName('hello_world')
                    setLanguageCode('en_US')
                  }}
                  className="text-[11px] font-mono text-[var(--color-primary-ink)] hover:underline"
                >
                  Use hello_world
                </button>
              </div>
              <input
                id="dispatch-template"
                type="text"
                value={templateName}
                onChange={(event) => setTemplateName(event.target.value)}
                placeholder="hello_world"
                className="w-full h-9 px-3 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] text-xs font-mono text-[var(--color-ink)] focus:outline-none focus:border-[var(--color-primary)]"
              />
            </div>
            <div className="space-y-1.5">
              <label
                htmlFor="dispatch-lang"
                className="text-xs font-semibold text-[var(--color-ink)] block"
              >
                Locale Code (e.g. en_US)
              </label>
              <input
                id="dispatch-lang"
                type="text"
                value={languageCode}
                onChange={(event) => setLanguageCode(event.target.value)}
                placeholder="en_US"
                className="w-full h-9 px-3 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] text-xs font-mono text-[var(--color-ink)] focus:outline-none focus:border-[var(--color-primary)]"
              />
            </div>
          </div>
        )}
      </div>

      {!dryRun && isTargetApproved && (
        <p className="text-xs text-[var(--color-warning-ink)] bg-[var(--color-warning-soft)] border border-[var(--color-warning-border)] rounded-xl p-3">
          Live mode transmits via Meta Cloud API. Outside an active 24h customer reply window, switch to <strong>Meta Template</strong> above (e.g. <code className="font-mono">hello_world</code> / <code className="font-mono">en_US</code>).
        </p>
      )}

      {isTargetFailed && (
        <div className="p-3.5 rounded-xl bg-[var(--color-danger-soft)] border border-[var(--color-danger-border)] space-y-2.5 text-xs text-[var(--color-danger-ink)]">
          <div className="flex items-start gap-2">
            <WarningCircle size={16} weight="fill" className="shrink-0 mt-0.5" />
            <span>
              Reminder #{targetReminder.reminder_id} is currently <strong>failed</strong> and cannot be dispatched until re-approved. Confirm your <code className="font-mono">WHATSAPP_ACCESS_TOKEN</code> on Render is active and not expired, then re-approve to retry.
            </span>
          </div>
          {onRetryFailedApproval && (
            <Button
              variant="secondary"
              size="sm"
              icon={<ShieldCheck size={14} weight="bold" />}
              onClick={() => onRetryFailedApproval(targetReminder)}
            >
              Re-approve #{targetReminder.reminder_id} for Retry
            </Button>
          )}
        </div>
      )}

      {isTargetSent && (
        <div className="p-3 rounded-xl bg-[var(--color-primary-soft)] border border-emerald-200 text-xs text-[var(--color-primary-ink)] flex items-center gap-2">
          <CheckCircle size={16} weight="fill" className="shrink-0" />
          <span>Reminder #{targetReminder.reminder_id} has already been sent via WhatsApp.</span>
        </div>
      )}

      {error && (
        <div className="flex items-start gap-2 p-3 rounded-xl bg-[var(--color-danger-soft)] border border-[var(--color-danger-border)] text-xs text-[var(--color-danger-ink)]">
          <WarningCircle size={16} weight="fill" className="shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {result && (
        <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-subtle)] p-4 space-y-2.5">
          <div className="flex items-center justify-between text-xs font-semibold">
            <span className="flex items-center gap-1.5 text-[var(--color-ink)]">
              {result.total === 0 || result.failed > 0 ? (
                <WarningCircle size={16} weight="fill" className="text-[var(--color-warning)]" />
              ) : (
                <CheckCircle size={16} weight="fill" className="text-[var(--color-primary)]" />
              )}
              <span>{result.dry_run ? 'Dry-Run Summary' : 'Live Dispatch Summary'}</span>
            </span>
            <span className="font-mono tabular-nums text-[var(--color-ink-secondary)]">
              Total {result.total} · Sent {result.sent} · Failed {result.failed}
            </span>
          </div>

          {result.total === 0 && (
            <p className="text-xs text-[var(--color-ink-muted)]">
              No <code className="font-mono">approved</code> reminders matched this dispatch request.
            </p>
          )}

          {result.results.length > 0 && (
            <div className="space-y-1.5 max-h-40 overflow-y-auto">
              {result.results.map((item) => (
                <div
                  key={item.reminder_id}
                  className="p-2.5 rounded-lg bg-[var(--color-surface)] border border-[var(--color-border)] text-xs flex flex-col gap-0.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[var(--color-ink)]">
                      #{item.reminder_id} · {item.customer_name}
                    </span>
                    <span className="font-mono uppercase text-[11px] font-semibold">
                      {item.delivery_status ? `${item.status} (${item.delivery_status})` : item.status}
                    </span>
                  </div>
                  {item.message_id && (
                    <span className="font-mono text-[11px] text-[var(--color-primary-ink)] break-all">
                      Message ID: {item.message_id}
                    </span>
                  )}
                  {item.delivery_note && (
                    <span className="text-[11px] text-[var(--color-warning-ink)] break-words">
                      {item.delivery_note}
                    </span>
                  )}
                  {item.error && (
                    <span className="text-[11px] text-[var(--color-danger-ink)] break-words">
                      {item.error}
                    </span>
                  )}
                </div>
              ))}
            </div>
          )}

          {result.errors.length > 0 && result.results.length === 0 && (
            <p className="text-xs text-[var(--color-danger-ink)]">{result.errors.join(' | ')}</p>
          )}
        </div>
      )}

      <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-[var(--color-border)]">
        <Button variant="ghost" onClick={onClose} disabled={submitting}>
          Close
        </Button>
        <Button
          variant={dryRun ? 'secondary' : 'primary'}
          disabled={!isTargetApproved || (useTemplate && !templateName.trim())}
          loading={submitting}
          icon={
            dryRun ? (
              <Eye size={15} weight="bold" />
            ) : (
              <PaperPlaneTilt size={15} weight="bold" />
            )
          }
          onClick={() =>
            onDispatch({
              dry_run: dryRun,
              reminder_id: targetReminder?.reminder_id ?? null,
              template_name: useTemplate ? templateName.trim() || null : null,
              language_code: useTemplate ? languageCode.trim() || 'en_US' : 'en_US',
            })
          }
        >
          {dryRun ? 'Run Dry Preview' : 'Send Live WhatsApp'}
        </Button>
      </div>
    </div>
  )
}

export function DispatchModal({
  open,
  targetReminder,
  approvedCount,
  submitting,
  result,
  error,
  onClose,
  onRetryFailedApproval,
  onDispatch,
}: DispatchModalProps) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      maxWidthClass="max-w-xl"
      title={
        targetReminder
          ? `WhatsApp Dispatch — Reminder #${targetReminder.reminder_id}`
          : `Batch WhatsApp Dispatch (${approvedCount} Approved)`
      }
      subtitle="Run a zero-cost dry-run preview first or dispatch live via Meta WhatsApp Cloud API."
    >
      {open && (
        <DispatchForm
          key={targetReminder ? String(targetReminder.reminder_id) : 'batch'}
          targetReminder={targetReminder}
          approvedCount={approvedCount}
          submitting={submitting}
          result={result}
          error={error}
          onClose={onClose}
          onRetryFailedApproval={onRetryFailedApproval}
          onDispatch={onDispatch}
        />
      )}
    </Modal>
  )
}
