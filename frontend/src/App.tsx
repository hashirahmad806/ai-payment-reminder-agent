import { CheckCircle, WarningCircle } from '@phosphor-icons/react'
import { useCallback, useEffect, useState } from 'react'
import { ApprovalModal } from './components/ApprovalModal'
import { ConnectionModal } from './components/ConnectionModal'
import { DispatchModal } from './components/DispatchModal'
import { Sidebar } from './components/layout/Sidebar'
import { TopBar } from './components/layout/TopBar'
import { Button } from './components/ui/Button'
import {
  ApiError,
  apiClient,
  loadConnectionSettings,
  saveConnectionSettings,
} from './lib/api'
import { AgentChatPage } from './pages/AgentChatPage'
import { CustomersPage } from './pages/CustomersPage'
import { DueQueuePage } from './pages/DueQueuePage'
import { LoginPage } from './pages/LoginPage'
import { OverviewPage } from './pages/OverviewPage'
import { RemindersPage } from './pages/RemindersPage'
import type {
  ConnectionSettings,
  DispatchSummaryResponse,
  DuePaymentItem,
  HealthResponse,
  NavRoute,
  ReminderHistoryItem,
  RootInfoResponse,
  SummaryReportResponse,
  WhatsAppStatusResponse,
} from './types/api'

const PAGE_TITLES: Record<NavRoute, string> = {
  overview: 'Overview',
  'due-queue': 'Due Queue',
  reminders: 'Approval & Dispatch',
  customers: 'Customers & Invoices',
  agent: 'AI Payment Assistant',
}

function getInitialRoute(): NavRoute {
  const hash = window.location.hash.replace(/^#/, '') as NavRoute
  return hash in PAGE_TITLES ? hash : 'overview'
}

export default function App() {
  const [settings, setSettings] = useState<ConnectionSettings>(() => loadConnectionSettings())
  const [signedOut, setSignedOut] = useState(false)
  const [route, setRoute] = useState<NavRoute>(() => getInitialRoute())
  const [reminderStatusFilter, setReminderStatusFilter] = useState<string>('all')
  const [mobileNavOpen, setMobileNavOpen] = useState(false)
  const [refreshNonce, setRefreshNonce] = useState(0)

  const [rootInfo, setRootInfo] = useState<RootInfoResponse | null>(null)
  const [health, setHealth] = useState<HealthResponse | null>(null)
  const [healthError, setHealthError] = useState<string | null>(null)
  const [authRequiredError, setAuthRequiredError] = useState<string | null>(null)

  const [loadingWorkspace, setLoadingWorkspace] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [creatingDrafts, setCreatingDrafts] = useState(false)
  const [syncingDelivery, setSyncingDelivery] = useState(false)

  const [summary, setSummary] = useState<SummaryReportResponse | null>(null)
  const [duePayments, setDuePayments] = useState<DuePaymentItem[]>([])
  const [reminders, setReminders] = useState<ReminderHistoryItem[]>([])
  const [whatsappStatus, setWhatsappStatus] = useState<WhatsAppStatusResponse | null>(null)

  const [connectionOpen, setConnectionOpen] = useState(false)
  const [approvalTarget, setApprovalTarget] = useState<ReminderHistoryItem | null>(null)
  const [approvalSubmitting, setApprovalSubmitting] = useState(false)
  const [approvalError, setApprovalError] = useState<string | null>(null)

  const [dispatchOpen, setDispatchOpen] = useState(false)
  const [dispatchTarget, setDispatchTarget] = useState<ReminderHistoryItem | null>(null)
  const [dispatchSubmitting, setDispatchSubmitting] = useState(false)
  const [dispatchResult, setDispatchResult] = useState<DispatchSummaryResponse | null>(null)
  const [dispatchError, setDispatchError] = useState<string | null>(null)

  const [toast, setToast] = useState<{ kind: 'success' | 'error'; text: string } | null>(null)

  const showToast = useCallback((kind: 'success' | 'error', text: string) => {
    setToast({ kind, text })
  }, [])

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(null), 5000)
    return () => window.clearTimeout(timer)
  }, [toast])

  const handleApiError = useCallback(
    (err: unknown) => {
      if (err instanceof ApiError) {
        if (err.status === 401) {
          setSignedOut(true)
          setAuthRequiredError(
            'Backend requires X-API-Key authentication. Enter your APP_API_KEY to continue.',
          )
          return
        }
        showToast('error', err.detail)
        return
      }
      showToast('error', 'Unexpected request error.')
    },
    [showToast],
  )

  const syncWorkspaceData = useCallback(async () => {
    try {
      const [rootRes, healthRes] = await Promise.all([
        apiClient.getRootInfo(settings),
        apiClient.getHealth(settings),
      ])
      setRootInfo(rootRes)
      setHealth(healthRes)
      setHealthError(null)
    } catch (err) {
      const msg = err instanceof ApiError ? err.detail : 'Unable to reach Render API.'
      setHealthError(msg)
      return
    }

    try {
      const [summaryRes, dueRes, remindersRes, waStatusRes] = await Promise.all([
        apiClient.getSummaryReport(settings),
        apiClient.getDuePayments(settings, 'all', 3),
        apiClient.getReminders(settings, { limit: 150, includeMessage: true }),
        apiClient.getWhatsAppStatus(settings).catch(() => null),
      ])
      setSummary(summaryRes)
      setDuePayments(dueRes.eligible_payments)
      setReminders(remindersRes.reminders)
      setWhatsappStatus(waStatusRes)
      setAuthRequiredError(null)
    } catch (err) {
      handleApiError(err)
    }
  }, [settings, handleApiError])

  const loadWorkspace = useCallback(
    async (isManualRefresh = false) => {
      if (isManualRefresh) {
        setRefreshing(true)
      } else {
        setLoadingWorkspace(true)
      }
      await syncWorkspaceData()
      setLoadingWorkspace(false)
      setRefreshing(false)
    },
    [syncWorkspaceData],
  )

  useEffect(() => {
    let active = true
    Promise.all([
      apiClient.getRootInfo(settings),
      apiClient.getHealth(settings),
    ])
      .then(([rootRes, healthRes]) => {
        if (!active) return null
        setRootInfo(rootRes)
        setHealth(healthRes)
        setHealthError(null)
        if (rootRes.api_key_protected && !settings.apiKey) {
          setLoadingWorkspace(false)
          return null
        }
        return Promise.all([
          apiClient.getSummaryReport(settings),
          apiClient.getDuePayments(settings, 'all', 3),
          apiClient.getReminders(settings, { limit: 150, includeMessage: true }),
          apiClient.getWhatsAppStatus(settings).catch(() => null),
        ])
      })
      .then((workspace) => {
        if (!active || !workspace) return
        const [summaryRes, dueRes, remindersRes, waStatusRes] = workspace
        setSummary(summaryRes)
        setDuePayments(dueRes.eligible_payments)
        setReminders(remindersRes.reminders)
        setWhatsappStatus(waStatusRes)
        setAuthRequiredError(null)
      })
      .catch((err) => {
        if (!active) return
        if (err instanceof ApiError && err.status === 401) {
          setSignedOut(true)
          setAuthRequiredError(
            'Backend requires X-API-Key authentication. Enter your APP_API_KEY to continue.',
          )
        } else {
          setHealthError(
            err instanceof ApiError ? err.detail : 'Unable to reach Render API.',
          )
        }
      })
      .finally(() => {
        if (active) {
          setLoadingWorkspace(false)
        }
      })
    return () => {
      active = false
    }
  }, [settings])

  function navigate(nextRoute: NavRoute, nextReminderStatus?: string) {
    setRoute(nextRoute)
    window.location.hash = nextRoute
    if (nextReminderStatus) {
      setReminderStatusFilter(nextReminderStatus)
    }
  }

  function handleAuthenticated(next: ConnectionSettings) {
    const saved = saveConnectionSettings(next)
    setSettings(saved)
    setSignedOut(false)
    setAuthRequiredError(null)
    setHealthError(null)
    setLoadingWorkspace(true)
  }

  function handleContinueWithoutKey() {
    setSignedOut(false)
    setAuthRequiredError(null)
    setHealthError(null)
    setLoadingWorkspace(true)
    setSettings(
      saveConnectionSettings({
        baseUrl: settings.baseUrl,
        apiKey: '',
      }),
    )
  }

  function handleSignOut() {
    setSignedOut(true)
    setAuthRequiredError(null)
    setSummary(null)
    setDuePayments([])
    setReminders([])
    setWhatsappStatus(null)
    setSettings(
      saveConnectionSettings({
        baseUrl: settings.baseUrl,
        apiKey: '',
      }),
    )
  }

  async function handleCreateDrafts(upcomingDays = 3) {
    setCreatingDrafts(true)
    try {
      const res = await apiClient.createPendingDrafts(settings, upcomingDays)
      showToast(
        'success',
        `Draft run complete: ${res.new_reminders} new pending, ${res.skipped_duplicates} already queued.`,
      )
      await loadWorkspace(true)
      setRefreshNonce((n) => n + 1)
    } catch (err) {
      handleApiError(err)
    } finally {
      setCreatingDrafts(false)
    }
  }

  async function handleApprovalSubmit(payload: {
    reminderId: number
    decision: 'approved' | 'rejected'
    reviewer_confirmed: boolean
    allow_retry_failed: boolean
    allow_retry_unconfirmed: boolean
  }) {
    setApprovalSubmitting(true)
    setApprovalError(null)
    try {
      const res = await apiClient.submitApproval(settings, payload.reminderId, {
        decision: payload.decision,
        reviewer_confirmed: payload.reviewer_confirmed,
        allow_retry_failed: payload.allow_retry_failed,
        allow_retry_unconfirmed: payload.allow_retry_unconfirmed,
      })
      showToast('success', `Reminder #${res.reminder_id} marked ${res.status}.`)
      setApprovalTarget(null)
      await loadWorkspace(true)
      setRefreshNonce((n) => n + 1)
    } catch (err) {
      setApprovalError(err instanceof ApiError ? err.detail : 'Approval failed.')
    } finally {
      setApprovalSubmitting(false)
    }
  }

  async function handleDispatchSubmit(payload: {
    dry_run: boolean
    reminder_id: number | null
    template_name: string | null
    language_code: string
  }) {
    setDispatchSubmitting(true)
    setDispatchError(null)
    try {
      const res = await apiClient.sendReminders(settings, payload)
      setDispatchResult(res)
      if (!res.dry_run) {
        await loadWorkspace(true)
        setRefreshNonce((n) => n + 1)
      }
    } catch (err) {
      setDispatchError(err instanceof ApiError ? err.detail : 'Dispatch request failed.')
    } finally {
      setDispatchSubmitting(false)
    }
  }

  async function handleSyncDelivery() {
    setSyncingDelivery(true)
    try {
      const res = await apiClient.syncDeliveryStatuses(settings)
      showToast(
        'success',
        `Synced WhatsApp receipts: checked ${res.checked}, updated ${res.updated}.`,
      )
      await loadWorkspace(true)
      setRefreshNonce((n) => n + 1)
    } catch (err) {
      handleApiError(err)
    } finally {
      setSyncingDelivery(false)
    }
  }

  const approvedCount = reminders.filter((item) => item.status === 'approved').length
  const liveDispatchTarget = dispatchTarget
    ? (reminders.find((item) => item.reminder_id === dispatchTarget.reminder_id) ??
      dispatchTarget)
    : null

  const bootstrapping = rootInfo === null && !healthError
  const showLogin =
    signedOut || (!settings.apiKey && rootInfo?.api_key_protected !== false)

  if (showLogin) {
    return (
      <LoginPage
        settings={settings}
        rootInfo={rootInfo}
        health={health}
        bootstrapping={bootstrapping}
        error={authRequiredError ?? healthError}
        allowKeylessAccess={rootInfo?.api_key_protected === false}
        onAuthenticated={handleAuthenticated}
        onContinueWithoutKey={handleContinueWithoutKey}
      />
    )
  }

  return (
    <div className="min-h-[100dvh] bg-[var(--color-canvas)] text-[var(--color-ink)]">
      <Sidebar
        activeRoute={route}
        onNavigate={(next) => navigate(next)}
        mobileOpen={mobileNavOpen}
        onCloseMobile={() => setMobileNavOpen(false)}
        health={health}
        healthError={healthError}
        whatsappStatus={whatsappStatus}
        summary={summary}
        onOpenConnection={() => setConnectionOpen(true)}
      />

      <div className="lg:pl-60 flex flex-col min-h-[100dvh]">
        <TopBar
          pageTitle={PAGE_TITLES[route]}
          hasApiKey={Boolean(settings.apiKey)}
          apiKeyProtected={rootInfo?.api_key_protected ?? null}
          creatingDrafts={creatingDrafts}
          refreshing={refreshing}
          onOpenMobileNav={() => setMobileNavOpen(true)}
          onOpenConnection={() => setConnectionOpen(true)}
          onSignOut={handleSignOut}
          onRefresh={() => {
            void loadWorkspace(true)
            setRefreshNonce((n) => n + 1)
          }}
          onCreateDrafts={() => void handleCreateDrafts(3)}
        />

        <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-5">
          {toast && (
            <div
              role="status"
              className={[
                'flex items-center gap-2.5 px-4 py-3 rounded-xl border text-xs font-medium shadow-xs animate-fade-up',
                toast.kind === 'success'
                  ? 'bg-[var(--color-primary-soft)] border-emerald-200 text-[var(--color-primary-ink)]'
                  : 'bg-[var(--color-danger-soft)] border-[var(--color-danger-border)] text-[var(--color-danger-ink)]',
              ].join(' ')}
            >
              {toast.kind === 'success' ? (
                <CheckCircle size={17} weight="fill" className="shrink-0" />
              ) : (
                <WarningCircle size={17} weight="fill" className="shrink-0" />
              )}
              <span>{toast.text}</span>
            </div>
          )}

          {(healthError || authRequiredError) && (
            <div className="p-4 rounded-xl bg-[var(--color-warning-soft)] border border-[var(--color-warning-border)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-2.5 text-xs text-[var(--color-warning-ink)]">
                <WarningCircle size={18} weight="fill" className="shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold">
                    {authRequiredError ? 'API Authentication Required' : 'Backend Connection Warning'}
                  </p>
                  <p className="mt-0.5">{authRequiredError || healthError}</p>
                </div>
              </div>
              <Button variant="secondary" size="sm" onClick={() => setConnectionOpen(true)}>
                Open Connection Settings
              </Button>
            </div>
          )}

          {route === 'overview' && (
            <OverviewPage
              loading={loadingWorkspace}
              summary={summary}
              whatsappStatus={whatsappStatus}
              duePayments={duePayments}
              reminders={reminders}
              creatingDrafts={creatingDrafts}
              onCreateDrafts={() => void handleCreateDrafts(3)}
              onReviewReminder={(reminder) => {
                setApprovalError(null)
                setApprovalTarget(reminder)
              }}
              onDispatchReminder={(reminder) => {
                setDispatchTarget(reminder)
                setDispatchResult(null)
                setDispatchError(null)
                setDispatchOpen(true)
              }}
              onNavigate={navigate}
            />
          )}

          {route === 'due-queue' && (
            <DueQueuePage
              settings={settings}
              refreshNonce={refreshNonce}
              creatingDrafts={creatingDrafts}
              onCreateDrafts={(days) => void handleCreateDrafts(days)}
              onError={handleApiError}
            />
          )}

          {route === 'reminders' && (
            <RemindersPage
              loading={loadingWorkspace}
              reminders={reminders}
              whatsappStatus={whatsappStatus}
              syncingDelivery={syncingDelivery}
              statusFilter={reminderStatusFilter}
              onStatusFilterChange={setReminderStatusFilter}
              onReviewReminder={(reminder) => {
                setApprovalError(null)
                setApprovalTarget(reminder)
              }}
              onDispatchSingle={(reminder) => {
                setDispatchTarget(reminder)
                setDispatchResult(null)
                setDispatchError(null)
                setDispatchOpen(true)
              }}
              onDispatchAllApproved={() => {
                setDispatchTarget(null)
                setDispatchResult(null)
                setDispatchError(null)
                setDispatchOpen(true)
              }}
              onSyncDelivery={() => void handleSyncDelivery()}
            />
          )}

          {route === 'customers' && (
            <CustomersPage
              settings={settings}
              refreshNonce={refreshNonce}
              onError={handleApiError}
            />
          )}

          {route === 'agent' && (
            <AgentChatPage
              settings={settings}
              health={health}
              onRefreshWorkspace={() => {
                void loadWorkspace(true)
                setRefreshNonce((n) => n + 1)
              }}
              onRequireAuth={() => setConnectionOpen(true)}
            />
          )}
        </main>
      </div>

      <ConnectionModal
        open={connectionOpen}
        settings={settings}
        onClose={() => setConnectionOpen(false)}
        onSave={(next) => {
          const saved = saveConnectionSettings(next)
          setSettings(saved)
          setAuthRequiredError(null)
          showToast('success', 'Connection settings saved.')
        }}
      />

      <ApprovalModal
        reminder={approvalTarget}
        submitting={approvalSubmitting}
        error={approvalError}
        onClose={() => setApprovalTarget(null)}
        onSubmit={(payload) => void handleApprovalSubmit(payload)}
      />

      <DispatchModal
        open={dispatchOpen}
        targetReminder={liveDispatchTarget}
        approvedCount={approvedCount}
        whatsappStatus={whatsappStatus}
        submitting={dispatchSubmitting}
        result={dispatchResult}
        error={dispatchError}
        onClose={() => setDispatchOpen(false)}
        onRetryFailedApproval={(reminder) => {
          setDispatchOpen(false)
          setApprovalError(null)
          setApprovalTarget(reminder)
        }}
        onDispatch={(payload) => void handleDispatchSubmit(payload)}
      />
    </div>
  )
}
