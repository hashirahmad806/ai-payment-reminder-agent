import { ArrowLeft, CircleNotch } from '@phosphor-icons/react'
import { lazy, Suspense, useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { ErrorBoundary } from './components/ErrorBoundary'
import { Button } from './components/ui/Button'
import { pageTitle } from './lib/pageTitles'
import { useAuth } from './state/AuthContext'

// Each area loads on first visit, so the public site never ships workspace code.
const PublicLayout = lazy(() => import('./layouts/PublicLayout').then((module) => ({ default: module.PublicLayout })))
const WorkspaceLayout = lazy(() => import('./layouts/WorkspaceLayout').then((module) => ({ default: module.WorkspaceLayout })))
const LoginPage = lazy(() => import('./pages/auth/LoginPage').then((module) => ({ default: module.LoginPage })))
const OnboardingPage = lazy(() => import('./pages/auth/OnboardingPage').then((module) => ({ default: module.OnboardingPage })))
const HomePage = lazy(() => import('./pages/public/HomePage').then((module) => ({ default: module.HomePage })))
const IntegrationsPage = lazy(() => import('./pages/public/IntegrationsPage').then((module) => ({ default: module.IntegrationsPage })))
const PlatformPage = lazy(() => import('./pages/public/PlatformPage').then((module) => ({ default: module.PlatformPage })))
const SolutionsPage = lazy(() => import('./pages/public/SolutionsPage').then((module) => ({ default: module.SolutionsPage })))
const AgentPage = lazy(() => import('./pages/workspace/AgentPage').then((module) => ({ default: module.AgentPage })))
const BorrowersPage = lazy(() => import('./pages/workspace/BorrowersPage').then((module) => ({ default: module.BorrowersPage })))
const ImportPage = lazy(() => import('./pages/workspace/ImportPage').then((module) => ({ default: module.ImportPage })))
const DueQueuePage = lazy(() => import('./pages/workspace/DueQueuePage').then((module) => ({ default: module.DueQueuePage })))
const OverviewPage = lazy(() => import('./pages/workspace/OverviewPage').then((module) => ({ default: module.OverviewPage })))
const RemindersPage = lazy(() => import('./pages/workspace/RemindersPage').then((module) => ({ default: module.RemindersPage })))
const ClientsPage = lazy(() => import('./pages/ClientsPage').then((module) => ({ default: module.ClientsPage })))
const SettingsPage = lazy(() => import('./pages/workspace/SettingsPage').then((module) => ({ default: module.SettingsPage })))
const SurveysPage = lazy(() => import('./pages/workspace/SurveysPage').then((module) => ({ default: module.SurveysPage })))
const WorkspacesPage = lazy(() => import('./pages/WorkspacesPage').then((module) => ({ default: module.WorkspacesPage })))

/** Starts each page at the top with its own title, and tells screen readers the page changed. */
function PageChange() {
  const { pathname, hash } = useLocation()
  const shown = useRef(pathname)
  useEffect(() => {
    document.title = pageTitle(pathname)
    if (shown.current === pathname) return
    shown.current = pathname
    document.querySelector<HTMLElement>('main[tabindex]')?.focus({ preventScroll: true })
  }, [pathname])
  useEffect(() => {
    if (hash) return
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' })
  }, [pathname, hash])
  return null
}

const SLOW_START_MS = 5000

function BootScreen() {
  const [slow, setSlow] = useState(false)
  useEffect(() => {
    const timer = window.setTimeout(() => setSlow(true), SLOW_START_MS)
    return () => window.clearTimeout(timer)
  }, [])
  return (
    <main className="min-h-[100dvh] flex items-center justify-center bg-[var(--color-canvas)] px-6">
      <div className="flex flex-col items-center gap-3 text-center">
        <CircleNotch
          size={30}
          weight="bold"
          className="animate-spin text-[var(--color-primary)]"
        />
        <p className="text-sm font-semibold text-[var(--color-ink)]">Opening PayPulse…</p>
        <p role="status" className="text-sm text-[var(--color-ink-muted)]">
          {slow ? 'The server is waking up. This can take up to a minute.' : 'One moment.'}
        </p>
      </div>
    </main>
  )
}

function ConnectionProblem() {
  const { error, refresh, logout } = useAuth()
  const [busy, setBusy] = useState(false)

  async function retry() {
    setBusy(true)
    await refresh()
    setBusy(false)
  }

  return (
    <main className="crash-screen min-h-[100dvh]">
      <h1>PayPulse is not responding</h1>
      <p role="status">{error} You are still signed in.</p>
      <div>
        <Button loading={busy} onClick={() => void retry()}>Try again</Button>
        <Button variant="secondary" onClick={() => void logout()}>Sign out</Button>
      </div>
    </main>
  )
}

function NoWorkspace() {
  const { logout, user } = useAuth()
  return (
    <main className="min-h-[100dvh] flex items-center justify-center bg-[var(--color-canvas)] px-6">
      <div className="w-full max-w-md rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] p-8 text-center shadow-[var(--shadow-card)]">
        <h1 className="text-xl font-bold tracking-tight text-[var(--color-ink)]">
          No workspace available
        </h1>
        <p className="mt-2 text-sm text-[var(--color-ink-secondary)]">
          {user?.email
            ? `${user.email} is not a member of an active PayPulse workspace.`
            : 'Your session is not linked to an active PayPulse workspace.'}
        </p>
        <div className="mt-6 flex flex-col justify-center gap-2 sm:flex-row">
          <Link
            to="/workspaces"
            className="inline-flex h-11 items-center justify-center rounded-full bg-[var(--color-primary-strong)] px-4 text-sm font-semibold text-white hover:bg-[var(--color-primary-strong-hover)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-primary)]"
          >
            Join or create a workspace
          </Link>
          <button
            type="button"
            onClick={() => void logout()}
            className="inline-flex h-11 items-center justify-center rounded-full border border-[var(--color-border)] px-4 text-sm font-semibold text-[var(--color-ink)] hover:bg-[var(--color-surface-subtle)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-primary)]"
          >
            Sign out
          </button>
        </div>
      </div>
    </main>
  )
}

function RequireAuth({ children }: { children: ReactNode }) {
  const { bootstrapping, token, user } = useAuth()
  const location = useLocation()

  if (bootstrapping) return <BootScreen />
  if (!token) return <Navigate to="/login" replace state={{ from: location.pathname }} />
  if (!user) return <ConnectionProblem />
  return children
}

function RequireWorkspace({ children }: { children: ReactNode }) {
  const { bootstrapping, token, user, activeWorkspace } = useAuth()
  const location = useLocation()

  if (bootstrapping) return <BootScreen />
  if (!token) return <Navigate to="/login" replace state={{ from: location.pathname }} />
  if (!user) return <ConnectionProblem />
  if (!activeWorkspace) return <NoWorkspace />
  return children
}

function NotFoundPage() {
  return (
    <main className="min-h-[100dvh] flex items-center justify-center bg-[var(--color-canvas)] px-6">
      <div className="max-w-lg text-center">
        <p className="font-mono text-xs font-semibold tracking-[0.2em] text-[var(--color-primary-strong)]">
          404 · ROUTE NOT FOUND
        </p>
        <h1 className="mt-4 text-3xl font-extrabold tracking-tight text-[var(--color-ink)] sm:text-4xl">
          This page is outside the PayPulse loop.
        </h1>
        <p className="mt-3 text-sm text-[var(--color-ink-secondary)]">
          Return to the homepage or open your company workspace.
        </p>
        <div className="mt-7 flex flex-col justify-center gap-2 sm:flex-row">
          <Link
            to="/"
            className="inline-flex h-11 items-center justify-center gap-2 rounded-full bg-[var(--color-primary-strong)] px-4 text-sm font-semibold text-white hover:bg-[var(--color-primary-strong-hover)]"
          >
            <ArrowLeft size={16} weight="bold" /> Back to homepage
          </Link>
          <Link
            to="/app/overview"
            className="inline-flex h-11 items-center justify-center rounded-full border border-[var(--color-border)] px-4 text-sm font-semibold text-[var(--color-ink)] hover:bg-[var(--color-surface-subtle)]"
          >
            Open workspace
          </Link>
        </div>
      </div>
    </main>
  )
}

export default function App() {
  const { pathname } = useLocation()
  return (
    <ErrorBoundary resetKey={pathname}>
      <PageChange />
      <Suspense fallback={<BootScreen />}>
      <Routes>
        <Route element={<PublicLayout />}>
          <Route index element={<HomePage />} />
          <Route path="platform" element={<PlatformPage />} />
          <Route path="integrations" element={<IntegrationsPage />} />
          <Route path="solutions" element={<SolutionsPage />} />
          <Route path="customers" element={<SolutionsPage />} />
          <Route path="login" element={<LoginPage />} />
          <Route path="onboarding" element={<OnboardingPage />} />
        </Route>
        <Route
          path="workspaces"
          element={
            <RequireAuth>
              <WorkspacesPage />
            </RequireAuth>
          }
        />
        <Route
          path="app"
          element={
            <RequireWorkspace>
              <WorkspaceLayout />
            </RequireWorkspace>
          }
        >
          <Route index element={<Navigate to="overview" replace />} />
          <Route path="overview" element={<OverviewPage />} />
          <Route path="borrowers" element={<BorrowersPage />} />
          <Route path="borrowers/import" element={<ImportPage />} />
          <Route path="due-queue" element={<DueQueuePage />} />
          <Route path="reminders" element={<RemindersPage />} />
          <Route path="surveys" element={<SurveysPage />} />
          <Route path="agent" element={<AgentPage />} />
          <Route path="settings" element={<SettingsPage />} />
        </Route>
        <Route
          path="admin"
          element={
            <RequireWorkspace>
              <WorkspaceLayout />
            </RequireWorkspace>
          }
        >
          <Route index element={<ClientsPage />} />
        </Route>
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
      </Suspense>
    </ErrorBoundary>
  )
}
