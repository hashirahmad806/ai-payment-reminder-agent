import {
  CheckCircle,
  Eye,
  PaperPlaneTilt,
  ShieldCheck,
  WarningCircle,
} from '@phosphor-icons/react'
import { useState } from 'react'
import { formatPhoneDisplay, formatPKR, resolveReminderDeliveryBadge } from '../lib/formatters'
import type {
  DispatchSummaryResponse,
  ReminderHistoryItem,
  WhatsAppStatusResponse,
  WhatsAppTemplateInfo,
} from '../types/api'
import { StatusBadge } from './ui/Badge'
import { Button } from './ui/Button'
import { Modal } from './ui/Modal'

interface DispatchModalProps {
  open: boolean
  targetReminder: ReminderHistoryItem | null
  approvedCount: number
  whatsappStatus: WhatsAppStatusResponse | null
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

function pickInitialTemplate(
  whatsappStatus: WhatsAppStatusResponse | null,
): { name: string; language: string } {
  const usable = (whatsappStatus?.templates || []).filter((t) => !t.has_media_header)
  if (whatsappStatus?.default_template_name) {
    const matched = usable.find(
      (t) => t.name.toLowerCase() === whatsappStatus.default_template_name?.toLowerCase(),
    )
    return {
      name: whatsappStatus.default_template_name,
      language: matched?.language || whatsappStatus.default_template_language || 'en_US',
    }
  }
  const preferred =
    usable.find((t) => t.name.toLowerCase() === 'reminder') ??
    usable.find((t) => t.name.toLowerCase() === 'hello_world') ??
    usable[0]
  if (preferred) {
    return { name: preferred.name, language: preferred.language || 'en_US' }
  }
  return { name: 'hello_world', language: 'en_US' }
}

function DispatchForm({
  targetReminder,
  approvedCount,
  whatsappStatus,
  submitting,
  result,
  error,
  onClose,
  onRetryFailedApproval,
  onDispatch,
}: Omit<DispatchModalProps, 'open'>) {
  const initialTemplate = pickInitialTemplate(whatsappStatus)
  const [dryRun, setDryRun] = useState(true)
  const [useTemplate, setUseTemplate] = useState(true)
  const [templateName, setTemplateName] = useState(initialTemplate.name)
  const [languageCode, setLanguageCode] = useState(initialTemplate.language)

  const usableTemplates: WhatsAppTemplateInfo[] = (whatsappStatus?.templates || []).filter(
    (t) => !t.has_media_header,
  )

  const isGreenApi = whatsappStatus?.provider === 'green_api'
  const isTargetApproved = targetReminder ? targetReminder.status === 'approved' : approvedCount > 0
  const isTargetFailed = targetReminder?.status === 'failed'
  const isTargetConfirmedDelivered =
    targetReminder?.status === 'sent' &&
    (targetReminder.delivery_status === 'delivered' || targetReminder.delivery_status === 'read')
  const isTargetQueuedUnconfirmed =
    targetReminder?.status === 'sent' && !isTargetConfirmedDelivered

  const isMetaBlocked = whatsappStatus?.can_send_message === 'BLOCKED'

  const anyQueuedUnconfirmed =
    Boolean(result && !result.dry_run) &&
    Boolean(
      result?.results.some(
        (item) =>
          item.status === 'sent' &&
          item.delivery_status !== 'delivered' &&
          item.delivery_status !== 'read',
      ),
    )

  return (
    <div className="space-y-4">
      {targetReminder ? (
        <div className="p-3.5 rounded-xl bg-[var(--color-surface-subtle)] border border-[var(--color-border)] flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <p className="font-semibold text-[var(--color-ink)]">
                {targetReminder.customer_name}
              </p>
              <StatusBadge status={resolveReminderDeliveryBadge(targetReminder)} />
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

      {isMetaBlocked && whatsappStatus && (
        <div className="p-3.5 rounded-xl bg-[var(--color-danger-soft)] border border-[var(--color-danger-border)] text-xs text-[var(--color-danger-ink)] space-y-1">
          <div className="flex items-center gap-2 font-bold">
            <WarningCircle size={16} weight="fill" className="shrink-0" />
            <span>
              {isGreenApi
                ? 'Green-API Instance Not Authorized'
                : 'Meta Cloud API Blocked Outbound Sending'}
            </span>
          </div>
          {whatsappStatus.blockers.map((b, idx) => (
            <p key={`${b.entity_type}-${idx}`}>
              <strong>{b.error_code ? `Error ${b.error_code}` : b.entity_type}:</strong> {b.message}
              {b.solution ? ` (${b.solution})` : ''}
            </p>
          ))}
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

      {isGreenApi ? (
        <div className="p-3.5 rounded-xl bg-[var(--color-primary-soft)]/60 border border-emerald-200 text-xs text-[var(--color-primary-ink)] space-y-1">
          <p className="font-semibold">Green-API Direct WhatsApp Text</p>
          <p>
            Sends the full personalized invoice reminder directly via your authorized WhatsApp sender{' '}
            <code className="font-mono">{whatsappStatus?.display_phone_number || ''}</code> (Developer plan allows up to 3 recipient chats/month).
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[var(--color-ink)]">
              WhatsApp Message Format
            </span>
            <div className="flex items-center gap-1 bg-[var(--color-surface-subtle)] p-0.5 rounded-lg border border-[var(--color-border)]">
              <button
                type="button"
                onClick={() => {
                  setUseTemplate(true)
                  if (!templateName) {
                    setTemplateName(initialTemplate.name)
                    setLanguageCode(initialTemplate.language)
                  }
                }}
                className={[
                  'px-2.5 py-1 rounded-md text-[11px] font-medium transition-all',
                  useTemplate
                    ? 'bg-[var(--color-surface)] text-[var(--color-ink)] font-semibold shadow-xs'
                    : 'text-[var(--color-ink-muted)]',
                ].join(' ')}
              >
                Meta Template (Recommended)
              </button>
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
                Free-Form Text (24h Only)
              </button>
            </div>
          </div>

          {useTemplate ? (
            <div className="space-y-2.5 p-3 rounded-xl bg-[var(--color-surface-subtle)]/70 border border-[var(--color-border)]">
              {usableTemplates.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] text-[var(--color-ink-muted)]">Approved on Meta:</span>
                  {usableTemplates.map((tpl) => {
                    const selected =
                      templateName.trim().toLowerCase() === tpl.name.toLowerCase() &&
                      languageCode.trim() === tpl.language
                    return (
                      <button
                        key={`${tpl.name}-${tpl.language}`}
                        type="button"
                        onClick={() => {
                          setTemplateName(tpl.name)
                          setLanguageCode(tpl.language)
                        }}
                        className={[
                          'text-[11px] font-mono px-2 py-0.5 rounded border transition-colors',
                          selected
                            ? 'bg-[var(--color-primary-soft)] border-emerald-300 text-[var(--color-primary-ink)] font-semibold'
                            : 'bg-[var(--color-surface)] border-[var(--color-border)] text-[var(--color-ink-secondary)] hover:bg-[var(--color-surface-subtle)]',
                        ].join(' ')}
                      >
                        {tpl.name} ({tpl.language})
                      </button>
                    )
                  })}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label
                    htmlFor="dispatch-template"
                    className="text-xs font-semibold text-[var(--color-ink)] block"
                  >
                    Meta Template Name
                  </label>
                  <input
                    id="dispatch-template"
                    type="text"
                    value={templateName}
                    onChange={(event) => setTemplateName(event.target.value)}
                    placeholder="reminder or hello_world"
                    className="w-full h-9 px-3 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] text-xs font-mono text-[var(--color-ink)] focus:outline-none focus:border-[var(--color-primary)]"
                  />
                </div>
                <div className="space-y-1.5">
                  <label
                    htmlFor="dispatch-lang"
                    className="text-xs font-semibold text-[var(--color-ink)] block"
                  >
                    Locale Code (e.g. en / en_US)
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
            </div>
          ) : (
            <p className="text-xs text-[var(--color-danger-ink)] bg-[var(--color-danger-soft)] border border-[var(--color-danger-border)] rounded-xl p-3">
              <strong>24-Hour Window Warning (Meta 131047):</strong> Free-form text ONLY arrives if this customer messaged your WhatsApp number within the last 24 hours. Otherwise Meta returns HTTP 200 OK and silently drops delivery. Switch to <strong>Meta Template</strong> above unless testing an active reply window.
            </p>
          )}
        </div>
      )}

      {!dryRun && isTargetApproved && useTemplate && !isMetaBlocked && !isGreenApi && (
        <p className="text-xs text-[var(--color-warning-ink)] bg-[var(--color-warning-soft)] border border-[var(--color-warning-border)] rounded-xl p-3">
          Live mode queues messages with Meta Cloud API. Actual phone delivery requires an active WABA payment method, recipient OTP verification if using Test Number, and Meta Webhook setup to confirm delivery.
        </p>
      )}

      {isTargetFailed && (
        <div className="p-3.5 rounded-xl bg-[var(--color-danger-soft)] border border-[var(--color-danger-border)] space-y-2.5 text-xs text-[var(--color-danger-ink)]">
          <div className="flex items-start gap-2">
            <WarningCircle size={16} weight="fill" className="shrink-0 mt-0.5" />
            <span>
              Reminder #{targetReminder.reminder_id} is currently <strong>failed</strong> and cannot be dispatched until re-approved. Resolve any account blocker above, then re-approve to retry.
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

      {isTargetQueuedUnconfirmed && targetReminder && (
        <div className="p-3.5 rounded-xl bg-[var(--color-warning-soft)] border border-[var(--color-warning-border)] space-y-2.5 text-xs text-[var(--color-warning-ink)]">
          <div className="flex items-start gap-2">
            <WarningCircle size={16} weight="fill" className="shrink-0 mt-0.5" />
            <span>
              {isGreenApi ? (
                <>
                  Reminder #{targetReminder.reminder_id} was dispatched via <strong>Green-API</strong> and is awaiting a delivered/read receipt. Use <strong>Sync Delivery</strong> on Reminders to check receipt status, or re-approve below to send again.
                </>
              ) : (
                <>
                  Reminder #{targetReminder.reminder_id} was only <strong>queued with Meta API</strong> — phone delivery has NOT been confirmed by a Meta webhook yet (or may have dropped silently if webhooks were unsubscribed).
                </>
              )}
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

      {isTargetConfirmedDelivered && targetReminder && (
        <div className="p-3 rounded-xl bg-[var(--color-primary-soft)] border border-emerald-200 text-xs text-[var(--color-primary-ink)] flex items-center gap-2">
          <CheckCircle size={16} weight="fill" className="shrink-0" />
          <span>
            Reminder #{targetReminder.reminder_id} is webhook-confirmed{' '}
            <strong>{targetReminder.delivery_status}</strong> on WhatsApp.
          </span>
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
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold">
            <span className="flex items-center gap-1.5 text-[var(--color-ink)]">
              {result.total === 0 || result.failed > 0 || (!isGreenApi && anyQueuedUnconfirmed) ? (
                <WarningCircle
                  size={16}
                  weight="fill"
                  className={
                    result.failed > 0 ? 'text-[var(--color-danger)]' : 'text-[var(--color-warning)]'
                  }
                />
              ) : (
                <CheckCircle size={16} weight="fill" className="text-[var(--color-primary)]" />
              )}
              <span>
                {result.dry_run
                  ? 'Dry-Run Summary'
                  : isGreenApi
                    ? result.failed > 0
                      ? 'Green-API Dispatch Failed'
                      : 'Sent via Green-API'
                    : anyQueuedUnconfirmed
                      ? 'Meta Queued (Delivery Unconfirmed)'
                      : result.failed > 0
                        ? 'Dispatch Blocked / Failed'
                        : 'Dispatch Summary'}
              </span>
            </span>
            <span className="font-mono tabular-nums text-[var(--color-ink-secondary)]">
              {result.dry_run
                ? `Total ${result.total} · Previewed ${result.sent}`
                : isGreenApi
                  ? `Total ${result.total} · Sent ${result.sent} · Failed ${result.failed}`
                  : `Total ${result.total} · Queued ${result.sent} · Failed ${result.failed}`}
            </span>
          </div>

          {result.total === 0 && (
            <p className="text-xs text-[var(--color-ink-muted)]">
              No <code className="font-mono">approved</code> reminders matched this dispatch request.
            </p>
          )}

          {result.results.length > 0 && (
            <div className="space-y-1.5 max-h-48 overflow-y-auto">
              {result.results.map((item) => {
                const itemGreen = item.provider === 'green_api' || isGreenApi
                const badgeLabel =
                  item.status === 'sent' && item.delivery_status === 'accepted' && !itemGreen
                    ? 'META QUEUED (UNCONFIRMED)'
                    : itemGreen && item.status === 'sent' && (item.delivery_status === 'sent' || item.delivery_status === 'accepted')
                      ? 'SENT TO WHATSAPP'
                      : item.delivery_status
                        ? `${item.status} (${item.delivery_status})`
                        : item.status
                return (
                  <div
                    key={item.reminder_id}
                    className="p-2.5 rounded-lg bg-[var(--color-surface)] border border-[var(--color-border)] text-xs flex flex-col gap-0.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[var(--color-ink)]">
                        #{item.reminder_id} · {item.customer_name}
                      </span>
                      <span className="font-mono uppercase text-[11px] font-semibold">
                        {badgeLabel}
                      </span>
                    </div>
                    {item.message_id && (
                      <span className="font-mono text-[11px] text-[var(--color-info-ink)] break-all">
                        Message ID: {item.message_id}
                      </span>
                    )}
                    {item.delivery_note && (
                      <span
                        className={[
                          'text-[11px] break-words',
                          itemGreen ? 'text-[var(--color-ink-muted)]' : 'text-[var(--color-warning-ink)]',
                        ].join(' ')}
                      >
                        {item.delivery_note}
                      </span>
                    )}
                    {item.error && (
                      <span className="text-[11px] text-[var(--color-danger-ink)] break-words">
                        {item.error}
                      </span>
                    )}
                  </div>
                )
              })}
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
          disabled={!isTargetApproved || (!isGreenApi && useTemplate && !templateName.trim())}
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
              template_name: !isGreenApi && useTemplate ? templateName.trim() || null : null,
              language_code: !isGreenApi && useTemplate ? languageCode.trim() || 'en_US' : 'en_US',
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
  whatsappStatus,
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
      subtitle={
        whatsappStatus?.provider === 'green_api'
          ? 'Run a zero-cost dry-run preview first or dispatch directly to WhatsApp via Green-API.'
          : 'Run a zero-cost dry-run preview first or dispatch an approved template via Meta WhatsApp Cloud API.'
      }
    >
      {open && (
        <DispatchForm
          key={`${targetReminder ? String(targetReminder.reminder_id) : 'batch'}-${whatsappStatus?.default_template_name ?? ''}`}
          targetReminder={targetReminder}
          approvedCount={approvedCount}
          whatsappStatus={whatsappStatus}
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
