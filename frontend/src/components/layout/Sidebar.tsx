import {
  CheckSquareOffset,
  ClockCountdown,
  Pulse,
  Robot,
  SquaresFour,
  UsersThree,
  X,
} from '@phosphor-icons/react'
import type { ReactNode } from 'react'
import type {
  HealthResponse,
  NavRoute,
  SummaryReportResponse,
  WhatsAppStatusResponse,
} from '../../types/api'

interface SidebarProps {
  activeRoute: NavRoute
  onNavigate: (route: NavRoute) => void
  mobileOpen: boolean
  onCloseMobile: () => void
  health: HealthResponse | null
  healthError: string | null
  whatsappStatus: WhatsAppStatusResponse | null
  summary: SummaryReportResponse | null
  onOpenConnection: () => void
}

interface NavItemConfig {
  id: NavRoute
  label: string
  icon: ReactNode
}

export function Sidebar({
  activeRoute,
  onNavigate,
  mobileOpen,
  onCloseMobile,
  health,
  healthError,
  whatsappStatus,
  summary,
  onOpenConnection,
}: SidebarProps) {
  const navItems: NavItemConfig[] = [
    { id: 'overview', label: 'Overview', icon: <SquaresFour size={19} weight="regular" /> },
    { id: 'due-queue', label: 'Due Queue', icon: <ClockCountdown size={19} weight="regular" /> },
    {
      id: 'reminders',
      label: 'Approval & Dispatch',
      icon: <CheckSquareOffset size={19} weight="regular" />,
    },
    { id: 'customers', label: 'Customers & Invoices', icon: <UsersThree size={19} weight="regular" /> },
    { id: 'agent', label: 'AI Agent', icon: <Robot size={19} weight="regular" /> },
  ]

  const pendingCount = summary?.pending_approval_count ?? 0
  const isHealthy = health?.status === 'healthy' && health?.database === 'ok'
  const isGreenApi =
    (whatsappStatus?.provider ?? health?.whatsapp_provider) === 'green_api'
  const waBlocked =
    whatsappStatus?.can_send_message === 'BLOCKED' ||
    (whatsappStatus?.blockers.length ?? 0) > 0
  const waNeedsAttention =
    !waBlocked &&
    !isGreenApi &&
    isHealthy &&
    Boolean(
      (whatsappStatus &&
        (!whatsappStatus.webhook_configured ||
          whatsappStatus.is_test_number ||
          whatsappStatus.can_send_message === 'LIMITED')) ||
        health?.whatsapp_webhook_configured === false,
    )

  const statusToneClass = !isHealthy || waNeedsAttention
    ? 'bg-[var(--color-warning-soft)] border-[var(--color-warning-border)] text-[var(--color-warning-ink)] hover:bg-amber-100/70'
    : waBlocked
      ? 'bg-[var(--color-danger-soft)] border-[var(--color-danger-border)] text-[var(--color-danger-ink)] hover:bg-rose-100/70'
      : 'bg-[var(--color-primary-soft)]/70 border-emerald-200/80 text-[var(--color-primary-ink)] hover:bg-[var(--color-primary-soft)]'

  const statusDotClass = waBlocked
    ? 'bg-[var(--color-danger)]'
    : !isHealthy || waNeedsAttention
      ? 'bg-[var(--color-warning)]'
      : 'bg-[var(--color-primary)] animate-pulse'

  const statusTitle = waBlocked
    ? isGreenApi
      ? 'Green-API Blocked'
      : 'WhatsApp Blocked (Meta)'
    : !isHealthy
      ? healthError
        ? 'API Connection Attention'
        : 'Checking Render Health...'
      : isGreenApi
        ? `${health.llm_provider?.toUpperCase() || 'LLM'} + Green-API Ready`
        : waNeedsAttention
          ? whatsappStatus?.is_test_number
            ? 'WhatsApp Sandbox · No Webhook'
            : 'WhatsApp Needs Webhook'
          : `${health.llm_provider?.toUpperCase() || 'LLM'} + WhatsApp Ready`

  const statusSubtitle = waBlocked && whatsappStatus?.blockers[0]?.error_code
    ? `Error ${whatsappStatus.blockers[0].error_code} · ${health?.llm_model || 'Blocked'}`
    : isGreenApi && whatsappStatus?.display_phone_number
      ? `${whatsappStatus.display_phone_number} · ${health?.llm_model || ''}`
      : health?.llm_model || 'Configure endpoint'

  const railContent = (
    <div className="flex flex-col justify-between h-full py-5 px-3 bg-[var(--color-surface)] border-r border-[var(--color-border)]">
      <div className="flex flex-col gap-6">
        <div className="flex items-center justify-between px-2.5">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[var(--color-primary)] text-white flex items-center justify-center shadow-xs">
              <Pulse size={19} weight="bold" />
            </div>
            <div className="flex flex-col">
              <span className="text-base font-bold tracking-tight text-[var(--color-ink)] leading-none">
                PayPulse
              </span>
              <span className="text-[11px] font-medium text-[var(--color-ink-muted)] mt-1">
                Operations Console
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close navigation menu"
            className="lg:hidden w-8 h-8 rounded-lg inline-flex items-center justify-center text-[var(--color-ink-muted)] hover:bg-[var(--color-surface-subtle)]"
          >
            <X size={18} weight="bold" />
          </button>
        </div>

        <nav className="flex flex-col gap-1" aria-label="Primary navigation">
          {navItems.map((item) => {
            const isActive = activeRoute === item.id
            return (
              <button
                key={item.id}
                type="button"
                aria-current={isActive ? 'page' : undefined}
                onClick={() => {
                  onNavigate(item.id)
                  onCloseMobile()
                }}
                className={[
                  'w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg text-sm',
                  'transition-colors duration-150 text-left',
                  isActive
                    ? 'bg-[var(--color-primary-soft)] text-[var(--color-primary-ink)] font-semibold'
                    : 'text-[var(--color-ink-muted)] hover:bg-[var(--color-surface-subtle)] hover:text-[var(--color-ink)] font-medium',
                ].join(' ')}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <span className="shrink-0">{item.icon}</span>
                  <span className="truncate">{item.label}</span>
                </span>
                {item.id === 'reminders' && pendingCount > 0 && (
                  <span className="px-2 py-0.5 rounded-full text-[11px] font-mono tabular-nums font-semibold bg-[var(--color-surface)] border border-[var(--color-border)] text-[var(--color-ink)]">
                    {pendingCount}
                  </span>
                )}
              </button>
            )
          })}
        </nav>
      </div>

      <div className="px-1 pt-4 border-t border-[var(--color-border)]">
        <button
          type="button"
          onClick={() => {
            onOpenConnection()
            onCloseMobile()
          }}
          className={[
            'w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl border text-left transition-colors duration-150',
            statusToneClass,
          ].join(' ')}
        >
          <span
            className={[
              'w-2 h-2 rounded-full shrink-0',
              statusDotClass,
            ].join(' ')}
          />
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold truncate">{statusTitle}</p>
            <p className="text-[11px] opacity-80 font-mono truncate mt-0.5">{statusSubtitle}</p>
          </div>
        </button>
      </div>
    </div>
  )

  return (
    <>
      <aside className="hidden lg:block fixed left-0 top-0 bottom-0 w-60 z-30">
        {railContent}
      </aside>

      {mobileOpen && (
        <div
          className="lg:hidden fixed inset-0 z-50 flex bg-slate-950/40 backdrop-blur-[2px]"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              onCloseMobile()
            }
          }}
        >
          <aside className="w-68 max-w-[85vw] h-full shadow-2xl">{railContent}</aside>
        </div>
      )}
    </>
  )
}
