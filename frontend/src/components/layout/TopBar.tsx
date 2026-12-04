import {
  ArrowsClockwise,
  List,
  LockKey,
  LockKeyOpen,
  PlusCircle,
  SignOut,
} from '@phosphor-icons/react'
import { Button } from '../ui/Button'

interface TopBarProps {
  pageTitle: string
  hasApiKey: boolean
  apiKeyProtected: boolean | null
  creatingDrafts: boolean
  refreshing: boolean
  onOpenMobileNav: () => void
  onOpenConnection: () => void
  onSignOut: () => void
  onRefresh: () => void
  onCreateDrafts: () => void
}

const SYSTEM_TODAY = new Date().toLocaleDateString('en-US', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
})

export function TopBar({
  pageTitle,
  hasApiKey,
  apiKeyProtected,
  creatingDrafts,
  refreshing,
  onOpenMobileNav,
  onOpenConnection,
  onSignOut,
  onRefresh,
  onCreateDrafts,
}: TopBarProps) {
  return (
    <header className="sticky top-0 z-20 h-16 bg-[var(--color-surface)]/92 backdrop-blur-md border-b border-[var(--color-border)] px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-3">
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileNav}
          aria-label="Open navigation menu"
          className="lg:hidden w-10 h-10 -ml-2 rounded-lg inline-flex items-center justify-center text-[var(--color-ink)] hover:bg-[var(--color-surface-subtle)]"
        >
          <List size={20} weight="bold" />
        </button>
        <div className="min-w-0">
          <h1 className="text-base sm:text-lg font-bold tracking-tight text-[var(--color-ink)] truncate">
            {pageTitle}
          </h1>
          <p className="hidden sm:block text-[11px] font-medium text-[var(--color-ink-muted)]">
            System Date: <span className="text-[var(--color-ink)]">{SYSTEM_TODAY}</span>
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2 sm:gap-3 shrink-0">
        <button
          type="button"
          onClick={onOpenConnection}
          title="Configure API URL and X-API-Key"
          className={[
            'inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border text-xs font-medium transition-colors',
            hasApiKey
              ? 'bg-[var(--color-primary-soft)] border-emerald-200 text-[var(--color-primary-ink)]'
              : apiKeyProtected
                ? 'bg-[var(--color-warning-soft)] border-[var(--color-warning-border)] text-[var(--color-warning-ink)]'
                : 'bg-[var(--color-surface-subtle)] border-[var(--color-border)] text-[var(--color-ink-secondary)] hover:bg-[var(--color-surface-hover)]',
          ].join(' ')}
        >
          {hasApiKey || apiKeyProtected ? (
            <LockKey size={14} weight="bold" />
          ) : (
            <LockKeyOpen size={14} weight="regular" />
          )}
          <span className="hidden md:inline">
            {hasApiKey
              ? 'X-API-Key Active'
              : apiKeyProtected
                ? 'Set X-API-Key'
                : 'API Connection'}
          </span>
        </button>

        {hasApiKey && (
          <button
            type="button"
            onClick={onSignOut}
            title="Sign out of the console"
            aria-label="Sign out of the console"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-ink-muted)] transition-colors hover:bg-[var(--color-surface-subtle)] hover:text-[var(--color-ink)]"
          >
            <SignOut size={15} weight="bold" />
          </button>
        )}

        <Button
          variant="secondary"
          size="sm"
          onClick={onRefresh}
          loading={refreshing}
          aria-label="Refresh workspace data"
          icon={<ArrowsClockwise size={15} weight="bold" />}
        >
          <span className="hidden sm:inline">Refresh</span>
        </Button>

        <Button
          variant="primary"
          size="sm"
          onClick={onCreateDrafts}
          loading={creatingDrafts}
          icon={<PlusCircle size={16} weight="bold" />}
        >
          <span>Create Pending Drafts</span>
        </Button>
      </div>
    </header>
  )
}
