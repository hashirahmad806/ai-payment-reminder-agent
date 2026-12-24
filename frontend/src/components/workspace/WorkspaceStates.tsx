import { WarningCircle, ArrowClockwise, Info } from '@phosphor-icons/react'
import type { ReactNode } from 'react'
import { Button } from '../ui/Button'
import { Card } from '../ui/Card'
import { SkeletonBlock } from '../ui/Skeleton'

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow: string
  title: string
  description?: string
  actions?: ReactNode
}) {
  return (
    <div className="dash-page-intro">
      <div>
        <span className="dash-page-kicker">{eyebrow}</span>
        <h2>{title}</h2>
        {description ? <p>{description}</p> : null}
      </div>
      {actions ? <div className="ws-intro-actions">{actions}</div> : null}
    </div>
  )
}

export function WorkspaceBanner({
  tone = 'info',
  title,
  message,
  action,
}: {
  tone?: 'info' | 'danger' | 'warning' | 'success'
  title?: string
  message: string
  action?: ReactNode
}) {
  const cls =
    tone === 'danger'
      ? 'bg-[var(--color-danger-soft)] text-[var(--color-danger-ink)] border border-[var(--color-danger-border)]'
      : tone === 'warning'
        ? 'bg-[var(--color-warning-soft)] text-[var(--color-warning-ink)] border border-[var(--color-warning-border)]'
        : tone === 'success'
          ? 'bg-[var(--color-primary-soft)] text-[var(--color-primary-ink)] border border-emerald-200'
          : 'bg-sky-50 text-sky-900 border border-sky-100'
  return (
    <div className={`ws-banner ${cls}`} role={tone === 'danger' ? 'alert' : 'status'}>
      {tone === 'danger' ? <WarningCircle size={18} weight="fill" className="mt-0.5 shrink-0" /> : <Info size={18} weight="fill" className="mt-0.5 shrink-0" />}
      <div className="min-w-0 flex-1">
        {title ? <div className="text-sm font-semibold">{title}</div> : null}
        <div className="text-sm">{message}</div>
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  )
}

export function WorkspaceErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <Card className="p-8">
      <div className="max-w-lg">
        <div className="w-11 h-11 rounded-xl bg-red-50 text-red-600 flex items-center justify-center mb-4">
          <WarningCircle size={22} weight="duotone" />
        </div>
        <h3 className="text-base font-semibold text-[var(--color-ink)]">Could not load this view</h3>
        <p className="text-sm text-[var(--color-ink-muted)] mt-1.5">{message}</p>
        {onRetry ? (
          <div className="mt-4">
            <Button variant="secondary" icon={<ArrowClockwise size={15} weight="bold" />} onClick={onRetry}>
              Retry
            </Button>
          </div>
        ) : null}
      </div>
    </Card>
  )
}

export function WorkspaceEmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: ReactNode
  title: string
  description: string
  action?: ReactNode
}) {
  return (
    <div className="ws-empty">
      <div className="ws-empty-icon">{icon}</div>
      <h3 className="text-sm font-semibold text-[var(--color-ink)]">{title}</h3>
      <p className="text-sm text-[var(--color-ink-muted)] mt-1 max-w-md mx-auto">{description}</p>
      {action ? <div className="mt-4 flex justify-center">{action}</div> : null}
    </div>
  )
}

export function WorkspaceSkeletonRows({ rows = 4 }: { rows?: number }) {
  return (
    <div className="p-5 space-y-3">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="grid grid-cols-12 gap-4 items-center">
          <SkeletonBlock className="col-span-3 h-4" />
          <SkeletonBlock className="col-span-2 h-4" />
          <SkeletonBlock className="col-span-2 h-4" />
          <SkeletonBlock className="col-span-2 h-4" />
          <SkeletonBlock className="col-span-2 h-6 rounded-full" />
          <SkeletonBlock className="col-span-1 h-8" />
        </div>
      ))}
    </div>
  )
}
