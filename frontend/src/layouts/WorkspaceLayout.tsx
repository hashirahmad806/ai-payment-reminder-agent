import { Suspense, useEffect, useRef, useState } from 'react'
import {
  ChatCircleDots,
  ClipboardText,
  Clock,
  GearSix,
  Handshake,
  List,
  PaperPlaneTilt,
  SignOut,
  Sparkle,
  SquaresFour,
  UsersThree,
  X,
} from '@phosphor-icons/react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../state/AuthContext'
import { roleLabel, titleCase } from '../lib/formatWorkspace'
import { usePointerEffects } from '../lib/publicMotion'
import { useNavCounts, type NavCounts } from '../lib/useNavCounts'
import { ErrorBoundary } from '../components/ErrorBoundary'
import { PayPulseMark } from '../components/public/PayPulseMark'
import { WorkspaceSkeletonRows } from '../components/workspace/WorkspaceStates'
import '../styles/workspace.css'

const NAV_ITEMS: {
  to: string
  label: string
  icon: typeof Clock
  count?: { key: keyof NavCounts; tone: 'neutral' | 'danger' | 'warning'; meaning: string }
}[] = [
  { to: '/app/overview', label: 'Overview', icon: SquaresFour },
  { to: '/app/borrowers', label: 'Borrowers & Loans', icon: UsersThree, count: { key: 'loans', tone: 'neutral', meaning: 'loans' } },
  { to: '/app/due-queue', label: 'Due & Return Queue', icon: Clock, count: { key: 'overdue', tone: 'danger', meaning: 'overdue' } },
  { to: '/app/reminders', label: 'Reminders & Delivery', icon: PaperPlaneTilt, count: { key: 'approvals', tone: 'warning', meaning: 'waiting for approval' } },
  { to: '/app/surveys', label: 'Surveys', icon: ClipboardText, count: { key: 'surveys', tone: 'warning', meaning: 'need attention' } },
  { to: '/app/agent', label: 'Company AI Agent', icon: Sparkle },
  { to: '/app/settings', label: 'Company Settings', icon: GearSix },
]

function initials(name: string) {
  return name.split(/[\s@.]+/).filter(Boolean).slice(0, 2).map((part) => part[0].toUpperCase()).join('')
}

export function WorkspaceLayout() {
  const { user, config, workspaces, activeWorkspace, activeWorkspaceId, setActiveWorkspaceId, logout, can } = useAuth()
  const [menuOpen, setMenuOpen] = useState(false)
  const location = useLocation()
  const closeRef = useRef<HTMLButtonElement | null>(null)
  const openRef = useRef<HTMLButtonElement | null>(null)
  const counts = useNavCounts(config, activeWorkspaceId, location.pathname)
  usePointerEffects()

  useEffect(() => {
    if (!menuOpen) return
    const opener = openRef.current
    closeRef.current?.focus()
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenuOpen(false)
    }
    // On a wide screen the menu is always visible, so there is nothing to close.
    const onResize = () => {
      if (window.innerWidth > 1024) setMenuOpen(false)
    }
    window.addEventListener('keydown', onKey)
    window.addEventListener('resize', onResize)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('resize', onResize)
      opener?.focus()
    }
  }, [menuOpen])

  const name = user?.full_name || user?.email || 'Signed in'
  const ai = activeWorkspace?.ai_provider ? titleCase(activeWorkspace.ai_provider) : 'No AI provider'
  const channel = activeWorkspace?.whatsapp_provider ? titleCase(activeWorkspace.whatsapp_provider) : null

  return (
    <div className="dashboard-shell ws-shell">
      <a href="#workspace-main" className="ws-skip-link">Skip to content</a>
      <div className={`mobile-drawer-backdrop ${menuOpen ? 'open' : ''}`} aria-hidden="true" onClick={() => setMenuOpen(false)} />

      <aside className={`dash-sidebar ${menuOpen ? 'open' : ''}`} aria-label="Workspace">
        <div>
          <div className="dash-brand-row">
            <Link to="/" className="ws-brand"><PayPulseMark size={32} /> PayPulse</Link>
            <Link to="/" className="status-pill status-neutral ws-public-link">Public site</Link>
            <button ref={closeRef} type="button" className="ws-menu-close" aria-label="Close menu" onClick={() => setMenuOpen(false)}>
              <X size={18} weight="bold" />
            </button>
          </div>

          <div className="dash-company-card">
            <label htmlFor="companySwitcher" className="dash-company-label">Company workspace</label>
            <select
              id="companySwitcher"
              className="form-control"
              value={activeWorkspaceId ?? ''}
              onChange={(event) => setActiveWorkspaceId(event.target.value)}
            >
              {workspaces.map((workspace) => (
                <option key={workspace.id} value={workspace.id}>{workspace.name} ({workspace.currency})</option>
              ))}
            </select>
            {activeWorkspace?.lending_type ? <p>{titleCase(activeWorkspace.lending_type)}</p> : null}
          </div>

          <nav className="dash-nav-list" aria-label="Company workspace">
            {NAV_ITEMS.map(({ to, label, icon: Icon, count }) => {
              const value = count && counts ? counts[count.key] : 0
              return (
                <NavLink
                  key={to}
                  to={to}
                  className={({ isActive }) => `dash-nav-btn ${isActive ? 'active' : ''}`}
                  onClick={() => setMenuOpen(false)}
                >
                  <span className="ws-nav-label"><Icon size={18} weight="bold" aria-hidden="true" />{label}</span>
                  {count && value > 0 ? (
                    <span className={`dash-nav-badge dash-nav-badge-${count.tone}`}>
                      {value}<span className="sr-only"> {count.meaning}</span>
                    </span>
                  ) : null}
                </NavLink>
              )
            })}
            {user?.is_platform_owner ? (
              <NavLink
                to="/admin"
                className={({ isActive }) => `dash-nav-btn ${isActive ? 'active' : ''}`}
                onClick={() => setMenuOpen(false)}
              >
                <span className="ws-nav-label"><Handshake size={18} weight="bold" aria-hidden="true" />Clients</span>
              </NavLink>
            ) : null}
          </nav>
        </div>

        <div className="dash-sidebar-account">
          <div className="dash-account-avatar" aria-hidden="true">{initials(name)}</div>
          <div className="dash-account-copy">
            <strong>{name}</strong>
            <span>{roleLabel(activeWorkspace?.role)}</span>
          </div>
          <button type="button" className="dash-add-company" aria-label="Sign out" title="Sign out" onClick={() => { void logout() }}>
            <SignOut size={16} weight="bold" />
          </button>
        </div>
      </aside>

      <div className="dash-main" inert={menuOpen}>
        <header className="dash-topbar">
          <div className="ws-topbar-main">
            <button
              ref={openRef}
              type="button"
              className="mobile-dash-drawer-btn"
              aria-label="Open menu"
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen(true)}
            >
              <List size={20} weight="bold" />
            </button>
            <div className="dash-topbar-copy">
              <span className="dash-topbar-label">COMPANY WORKSPACE</span>
              <h1>{activeWorkspace?.name || 'No workspace selected'}</h1>
              {activeWorkspace ? (
                <div className="dash-topbar-sub">
                  {[activeWorkspace.lending_type && titleCase(activeWorkspace.lending_type), activeWorkspace.currency, ai].filter(Boolean).join(' · ')}
                </div>
              ) : null}
            </div>
          </div>
          <div className="dash-topbar-status">
            {!can('write') ? <span className="status-pill status-warning">Read only</span> : null}
            <span className={`dash-provider-status ${channel ? 'is-configured' : ''}`}>
              <span aria-hidden="true" />{channel ? `${channel} selected` : 'WhatsApp not chosen'}
            </span>
            <Link to="/app/agent" className="btn-secondary-link ws-topbar-agent">
              <ChatCircleDots size={16} weight="bold" aria-hidden="true" /> <span>Ask the agent</span>
            </Link>
          </div>
        </header>
        <main className="dash-content" id="workspace-main" tabIndex={-1}>
          <div key={location.pathname} className="ws-page-enter">
            <ErrorBoundary resetKey={location.pathname}>
              <Suspense fallback={<WorkspaceSkeletonRows />}>
                <Outlet />
              </Suspense>
            </ErrorBoundary>
          </div>
        </main>
      </div>
    </div>
  )
}
