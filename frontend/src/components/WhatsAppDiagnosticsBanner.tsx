import { CheckCircle, WarningCircle, Wrench } from '@phosphor-icons/react'
import type { WhatsAppStatusResponse } from '../types/api'

interface WhatsAppDiagnosticsBannerProps {
  status: WhatsAppStatusResponse | null
}

export function WhatsAppDiagnosticsBanner({ status }: WhatsAppDiagnosticsBannerProps) {
  if (!status) return null

  const isGreenApi = status.provider === 'green_api'
  const isBlocked = status.can_send_message === 'BLOCKED' || status.blockers.length > 0

  if (isGreenApi && !isBlocked && status.can_send_message === 'AVAILABLE') {
    return (
      <div className="p-4 rounded-xl border bg-[var(--color-primary-soft)]/70 border-emerald-200 text-[var(--color-primary-ink)] space-y-1.5 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-bold text-sm">
            <CheckCircle size={18} weight="fill" className="shrink-0" />
            <span>Green-API WhatsApp Connected &amp; Authorized</span>
          </div>
          <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-white/80 border border-emerald-200">
            {status.display_phone_number || status.verified_name || 'Green-API'} · {status.account_mode || 'AUTHORIZED'}
          </span>
        </div>
        <p className="text-[11px] opacity-90">
          Direct personalized WhatsApp reminder messages are active via Green-API. Developer plan allows up to <strong>3 recipient chats/month</strong>; click <strong>Sync Delivery</strong> or set <code className="font-mono">webhookUrl</code> to <code className="font-mono">/webhooks/green-api</code> for delivered/read receipts.
        </p>
      </div>
    )
  }

  const hasNotices =
    isBlocked ||
    status.is_test_number ||
    !status.webhook_configured ||
    status.can_send_message === 'LIMITED' ||
    Boolean(status.live_check_error)

  if (!hasNotices) return null

  return (
    <div
      className={[
        'p-4 rounded-xl border space-y-2.5 text-xs',
        isBlocked
          ? 'bg-[var(--color-danger-soft)] border-[var(--color-danger-border)] text-[var(--color-danger-ink)]'
          : 'bg-[var(--color-warning-soft)] border-[var(--color-warning-border)] text-[var(--color-warning-ink)]',
      ].join(' ')}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 font-bold text-sm">
          {isBlocked ? (
            <WarningCircle size={18} weight="fill" className="shrink-0" />
          ) : (
            <Wrench size={17} weight="bold" className="shrink-0" />
          )}
          <span>
            {isBlocked
              ? `${isGreenApi ? 'Green-API' : 'Meta'} WhatsApp Delivery Blocked — Outbound Messages Will Not Arrive`
              : 'WhatsApp Delivery Requirements & Sandbox Diagnostics'}
          </span>
        </div>

        <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-white/70 border border-current/20">
          {status.display_phone_number || 'Unconfigured'} · {status.verified_name || 'WhatsApp'} ·{' '}
          {status.can_send_message}
        </span>
      </div>

      {status.blockers.length > 0 && (
        <ul className="space-y-1.5 list-disc pl-5">
          {status.blockers.map((blocker, idx) => (
            <li key={`${blocker.entity_type}-${blocker.error_code ?? idx}`}>
              <strong>
                {blocker.entity_type}
                {blocker.error_code !== null ? ` Error ${blocker.error_code}` : ''}:
              </strong>{' '}
              {blocker.message}
              {blocker.solution ? ` (${blocker.solution})` : ''}
            </li>
          ))}
        </ul>
      )}

      {!isBlocked && status.live_check_error && (
        <p>Live status check error: {status.live_check_error}</p>
      )}

      {!isGreenApi && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] opacity-90 pt-0.5">
          <span>
            Meta Webhook:{' '}
            <strong>
              {status.meta_webhook_subscribed === false
                ? 'Not subscribed in Meta App'
                : status.webhook_verify_token_set
                  ? 'Configured'
                  : 'Missing WHATSAPP_WEBHOOK_VERIFY_TOKEN'}
            </strong>
          </span>
          {status.is_test_number && (
            <span>
              Test Number Rule (131030): Recipient must be OTP-verified in Meta API Setup &quot;Manage phone number list&quot;.
            </span>
          )}
          {status.templates.length > 0 && (
            <span>
              Approved Meta Templates:{' '}
              <code className="font-mono">
                {status.templates
                  .filter((tpl) => !tpl.has_media_header)
                  .map((tpl) => `${tpl.name} (${tpl.language})`)
                  .join(', ')}
              </code>
            </span>
          )}
        </div>
      )}
    </div>
  )
}
