import {
  ArrowRight,
  CaretDown,
  CheckCircle,
  Eye,
  EyeSlash,
  Globe,
  Key,
  LockKey,
  ShieldCheck,
  WarningCircle,
} from '@phosphor-icons/react'
import { useState, type FormEvent } from 'react'
import { ApiError, apiClient, DEFAULT_RENDER_API_URL } from '../lib/api'
import type { ConnectionSettings, HealthResponse, RootInfoResponse } from '../types/api'
import { Button } from '../components/ui/Button'
import { BrandMark } from '../components/BrandMark'

interface LoginPageProps {
  settings: ConnectionSettings
  rootInfo: RootInfoResponse | null
  health: HealthResponse | null
  bootstrapping: boolean
  error: string | null
  allowKeylessAccess: boolean
  onAuthenticated: (settings: ConnectionSettings) => void
  onContinueWithoutKey: () => void
}

const FLOW_STEPS = [
  {
    label: 'Invoice',
    title: 'A due date enters the queue',
    detail: 'Payment windows and invoice context stay together in one ledger.',
  },
  {
    label: 'Review',
    title: 'A person approves every reminder',
    detail: 'Operators review the recipient and message before anything is sent.',
  },
  {
    label: 'Delivery',
    title: 'WhatsApp receipts close the loop',
    detail: 'Sent and failed outcomes stay visible in the reminder history.',
  },
]

function LoginShowcase({
  rootInfo,
  health,
  bootstrapping,
  error,
}: Pick<LoginPageProps, 'rootInfo' | 'health' | 'bootstrapping' | 'error'>) {
  const [activeStep, setActiveStep] = useState(1)
  const healthOk = health?.status === 'healthy' && health.database === 'ok'
  const statusLabel = bootstrapping
    ? 'Connecting to Render API'
    : healthOk
      ? 'Render API online'
      : error
        ? 'Deployment needs attention'
        : 'Render API unreachable'
  const statusDotClass = bootstrapping
    ? 'bg-amber-400 animate-pulse'
    : healthOk
      ? 'bg-emerald-400 animate-pulse'
      : 'bg-rose-400'

  const authLabel = rootInfo?.api_key_protected ? 'Key-protected' : 'Open workspace'
  const channelLabel =
    health?.whatsapp_provider === 'green_api'
      ? 'Green-API'
      : health?.whatsapp_provider === 'meta'
        ? 'Meta Cloud'
        : 'WhatsApp'
  const modelLabel = health?.llm_model || 'Default LLM'

  const activeFlow = FLOW_STEPS[activeStep]

  return (
    <aside className="relative hidden overflow-hidden bg-[#0b1220] text-white lg:flex lg:flex-col lg:justify-between lg:p-10 xl:p-14">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          backgroundImage:
            'radial-gradient(circle at 12% 8%, rgba(16, 185, 129, 0.22) 0%, transparent 42%), radial-gradient(circle at 92% 78%, rgba(5, 150, 105, 0.18) 0%, transparent 40%), linear-gradient(180deg, rgba(255,255,255,0.03) 0%, transparent 45%)',
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-[0.16]"
        style={{
          backgroundImage:
            'linear-gradient(rgba(148, 163, 184, 0.14) 1px, transparent 1px), linear-gradient(90deg, rgba(148, 163, 184, 0.14) 1px, transparent 1px)',
          backgroundSize: '56px 56px',
          maskImage: 'linear-gradient(180deg, black 8%, transparent 72%)',
        }}
      />

      <div className="relative z-10">
        <div className="flex items-center gap-3">
          <BrandMark className="h-10 w-10 rounded-xl" />
          <div className="flex flex-col">
            <span className="text-base font-bold leading-none tracking-tight">PayPulse</span>
            <span className="mt-1 text-[11px] font-medium text-slate-400">
              Operations Console
            </span>
          </div>
        </div>

        <div className="mt-12 max-w-[34rem]">
          <span className="inline-flex items-center gap-2 rounded-full border border-emerald-300/20 bg-emerald-300/10 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-emerald-200">
            <ShieldCheck size={14} weight="bold" />
            Secure operator access
          </span>

          <h1 className="mt-6 max-w-[34rem] text-[clamp(2.25rem,3.8vw,3.5rem)] font-extrabold leading-[1.02] tracking-[-0.045em]">
            Collections that keep people in control.
          </h1>

          <p className="mt-5 max-w-[30rem] text-[15px] leading-7 text-slate-300">
            Sign in to review dues, approve payment reminders, and dispatch through your
            connected WhatsApp channel with a full audit trail.
          </p>

          <div className="mt-8 max-w-[34rem] rounded-2xl border border-white/10 bg-white/[0.045] p-5 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] backdrop-blur">
            <div className="flex items-center justify-between gap-3">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-400">
                Reminder workflow
              </p>
              <span className="font-mono text-[10px] text-slate-500">
                0{activeStep + 1} / 0{FLOW_STEPS.length}
              </span>
            </div>

            <div
              role="group"
              aria-label="Preview reminder workflow stages"
              className="mt-4 grid grid-cols-3 gap-2"
            >
              {FLOW_STEPS.map((step, index) => (
                <button
                  key={step.label}
                  type="button"
                  aria-pressed={activeStep === index}
                  onClick={() => setActiveStep(index)}
                  className={[
                    'flex min-h-11 items-center gap-2 rounded-lg border px-2.5 text-left text-xs font-semibold',
                    'transition-[background-color,border-color,color,transform] duration-200 ease-out active:scale-[0.98]',
                    'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-300',
                    activeStep === index
                      ? 'border-emerald-300/40 bg-emerald-300/10 text-emerald-100'
                      : 'border-white/10 bg-slate-950/20 text-slate-400 hover:border-white/20 hover:text-slate-200',
                  ].join(' ')}
                >
                  <span className="font-mono text-[10px] opacity-70">0{index + 1}</span>
                  {step.label}
                </button>
              ))}
            </div>

            <div
              key={activeStep}
              aria-live="polite"
              className="mt-4 flex min-h-[4.25rem] items-start gap-3 border-t border-white/10 pt-4 animate-fade-up"
            >
              <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-emerald-300/20 bg-emerald-300/10 text-emerald-300">
                <CheckCircle size={15} weight="fill" />
              </span>
              <div>
                <p className="text-sm font-semibold text-slate-100">{activeFlow.title}</p>
                <p className="mt-1 text-xs leading-5 text-slate-400">{activeFlow.detail}</p>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="relative z-10 mt-10 max-w-[34rem]">
        <div className="flex items-center justify-between gap-4 border-t border-white/10 pt-4">
          <span className="inline-flex items-center gap-2 text-[11px] font-semibold text-slate-300">
            <span className={['h-2 w-2 rounded-full', statusDotClass].join(' ')} />
            {statusLabel}
          </span>
          <span className="truncate text-right font-mono text-[10px] text-slate-500">
            {authLabel} · {channelLabel} · {modelLabel}
          </span>
        </div>
        <p className="text-[11px] text-slate-500">
          PayPulse · Emerald Ledger Design System · Human approval required for every dispatch.
        </p>
      </div>
    </aside>
  )
}

function LoginForm({
  settings,
  rootInfo,
  bootstrapping,
  error,
  allowKeylessAccess,
  onAuthenticated,
  onContinueWithoutKey,
}: Omit<LoginPageProps, 'health'>) {
  const [baseUrl, setBaseUrl] = useState(settings.baseUrl)
  const [apiKey, setApiKey] = useState(settings.apiKey)
  const [showKey, setShowKey] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [localError, setLocalError] = useState<string | null>(null)
  const [activeField, setActiveField] = useState<'key' | 'url' | null>(null)

  const activeError = localError ?? error
  const keyRequired = rootInfo?.api_key_protected !== false
  const keyReady = !keyRequired || Boolean(apiKey.trim())
  const accessMessage = submitting
    ? 'Verifying the endpoint and operator key'
    : activeField === 'key'
      ? 'Your key is sent only to the configured API'
      : activeField === 'url'
        ? 'Set the API endpoint for this workspace'
        : keyReady
          ? 'Connection details are ready to verify'
          : 'Enter an operator key to continue'

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setLocalError(null)

    const candidate: ConnectionSettings = {
      baseUrl: baseUrl.trim() || DEFAULT_RENDER_API_URL,
      apiKey: apiKey.trim(),
    }

    if (keyRequired && !candidate.apiKey) {
      setLocalError('Enter the operator API key issued for this deployment.')
      return
    }

    setSubmitting(true)
    try {
      await apiClient.getHealth(candidate)
      await apiClient.getSummaryReport(candidate)
      onAuthenticated(candidate)
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 401) {
          setLocalError('That key was rejected. Check the APP_API_KEY value on your deployment.')
        } else {
          setLocalError(err.detail)
        }
      } else {
        setLocalError('Unable to verify this connection. Check the API URL and try again.')
      }
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="w-full animate-fade-up">
      <h1 className="sr-only lg:hidden">Sign in to the PayPulse Operations Console</h1>
      <div className="mb-8 flex items-center gap-3 lg:hidden">
        <BrandMark className="h-10 w-10 rounded-xl" />
        <div className="flex flex-col">
          <span className="text-base font-bold leading-none tracking-tight text-[var(--color-ink)]">
            PayPulse
          </span>
          <span className="mt-1 text-[11px] font-medium text-[var(--color-ink-muted)]">
            Operations Console
          </span>
        </div>
      </div>

      <div className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] p-6 shadow-[var(--shadow-modal)] sm:p-8">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--color-primary-ink)]">
              Console access
            </p>
            <h2 className="mt-2 text-[1.65rem] font-extrabold leading-tight tracking-[-0.035em] text-[var(--color-ink)]">
              Sign in to your workspace
            </h2>
            <p className="mt-2 text-sm leading-6 text-[var(--color-ink-muted)]">
              Authenticate with the operator key issued for this deployment. Requests are
              signed with an <span className="font-mono text-xs">X-API-Key</span> header.
            </p>
          </div>
          <span className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--color-primary-soft)] text-[var(--color-primary-ink)] sm:flex">
            <LockKey size={18} weight="bold" />
          </span>
        </div>

        <div
          aria-live="polite"
          className="mt-5 flex min-h-10 items-center gap-2.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-subtle)]/70 px-3.5 py-2.5"
        >
          <span
            className={[
              'h-2 w-2 shrink-0 rounded-full',
              submitting
                ? 'bg-[var(--color-warning)] animate-pulse'
                : keyReady
                  ? 'bg-[var(--color-primary)]'
                  : 'bg-[var(--color-ink-subtle)]',
            ].join(' ')}
          />
          <span className="min-w-0 flex-1 text-[11px] leading-4 text-[var(--color-ink-secondary)]">
            {accessMessage}
          </span>
          {keyReady && !submitting && (
            <CheckCircle
              size={16}
              weight="fill"
              className="shrink-0 text-[var(--color-primary)]"
              aria-hidden="true"
            />
          )}
        </div>

        <form className="mt-4 space-y-4" onSubmit={(event) => void handleSubmit(event)}>
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-3">
              <label
                htmlFor="login-api-key"
                className="flex items-center gap-1.5 text-xs font-semibold text-[var(--color-ink)]"
              >
                <Key size={15} weight="bold" />
                Operator API key
              </label>
              <span className="rounded-full border border-[var(--color-border)] bg-[var(--color-surface-subtle)] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--color-ink-muted)]">
                {keyRequired ? 'Required' : 'Optional'}
              </span>
            </div>

            <div className="relative">
              <Key
                size={16}
                weight="regular"
                className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--color-ink-subtle)]"
              />
              <input
                id="login-api-key"
                type={showKey ? 'text' : 'password'}
                value={apiKey}
                onFocus={() => setActiveField('key')}
                onBlur={() => setActiveField(null)}
                onChange={(event) => {
                  setApiKey(event.target.value)
                  if (localError) setLocalError(null)
                }}
                placeholder="Paste the APP_API_KEY value"
                autoComplete="off"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                className="h-11 w-full rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] pl-10 pr-12 font-mono text-sm text-[var(--color-ink)] transition-colors placeholder:font-sans placeholder:text-[var(--color-ink-subtle)] focus:border-[var(--color-primary)] focus:outline-none focus:ring-4 focus:ring-emerald-500/10"
              />
              <button
                type="button"
                onClick={() => setShowKey((visible) => !visible)}
                aria-label={showKey ? 'Hide API key' : 'Show API key'}
                aria-pressed={showKey}
                className="absolute right-1.5 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-[var(--color-ink-muted)] transition-colors hover:bg-[var(--color-surface-subtle)] hover:text-[var(--color-ink)]"
              >
                {showKey ? <EyeSlash size={16} /> : <Eye size={16} />}
              </button>
            </div>

            <p className="text-[11px] leading-5 text-[var(--color-ink-muted)]">
              Set by the deploy owner as <span className="font-mono">APP_API_KEY</span>. The key
              is kept in this browser session only.
            </p>
          </div>

          <details className="group rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-subtle)]/60">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-3.5 py-3 text-xs font-semibold text-[var(--color-ink-secondary)]">
              <span className="flex items-center gap-2">
                <Globe size={15} weight="regular" />
                Connection details
              </span>
              <CaretDown
                size={14}
                weight="bold"
                className="text-[var(--color-ink-muted)] transition-transform group-open:rotate-180"
              />
            </summary>
            <div className="space-y-2 border-t border-[var(--color-border)] px-3.5 pb-3.5 pt-3">
              <label
                htmlFor="login-base-url"
                className="text-[11px] font-semibold text-[var(--color-ink-secondary)]"
              >
                API base URL
              </label>
              <input
                id="login-base-url"
                type="url"
                value={baseUrl}
                onFocus={() => setActiveField('url')}
                onBlur={() => setActiveField(null)}
                onChange={(event) => setBaseUrl(event.target.value)}
                placeholder={DEFAULT_RENDER_API_URL}
                autoComplete="url"
                className="h-10 w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 font-mono text-xs text-[var(--color-ink)] transition-colors placeholder:text-[var(--color-ink-subtle)] focus:border-[var(--color-primary)] focus:outline-none focus:ring-4 focus:ring-emerald-500/10"
              />
              <div className="flex flex-wrap gap-2 pt-0.5">
                {import.meta.env.DEV && (
                  <button
                    type="button"
                    onClick={() => setBaseUrl('/api')}
                    className="rounded-md bg-[var(--color-surface)] px-2.5 py-1 text-[11px] font-mono text-[var(--color-ink-secondary)] ring-1 ring-[var(--color-border)] transition-colors hover:bg-[var(--color-surface-hover)]"
                  >
                    Use dev proxy (/api)
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setBaseUrl(DEFAULT_RENDER_API_URL)}
                  className="rounded-md bg-[var(--color-surface)] px-2.5 py-1 text-[11px] font-mono text-[var(--color-ink-secondary)] ring-1 ring-[var(--color-border)] transition-colors hover:bg-[var(--color-surface-hover)]"
                >
                  Use Render URL
                </button>
              </div>
            </div>
          </details>

          {activeError && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border border-[var(--color-danger-border)] bg-[var(--color-danger-soft)] p-3.5 text-xs leading-5 text-[var(--color-danger-ink)]"
            >
              <WarningCircle size={17} weight="fill" className="mt-0.5 shrink-0" />
              <span>{activeError}</span>
            </div>
          )}

          <Button
            type="submit"
            size="lg"
            loading={submitting}
            trailingIcon={<ArrowRight size={17} weight="bold" />}
            className="w-full"
          >
            {bootstrapping ? 'Checking deployment…' : 'Verify & enter console'}
          </Button>

          {allowKeylessAccess && (
            <Button
              type="button"
              variant="secondary"
              size="lg"
              className="w-full"
              onClick={onContinueWithoutKey}
            >
              Continue without a key
            </Button>
          )}
        </form>

        <div className="mt-5 flex items-center justify-between gap-3 border-t border-[var(--color-border)] pt-4">
          <p className="flex items-center gap-1.5 text-[11px] text-[var(--color-ink-muted)]">
            <ShieldCheck size={14} weight="bold" className="text-[var(--color-primary)]" />
            Human approval required
          </p>
          <p className="font-mono text-[10px] text-[var(--color-ink-subtle)]">v1.0 · Render</p>
        </div>
      </div>

      <p className="mt-5 px-2 text-center text-[11px] leading-5 text-[var(--color-ink-muted)]">
        Need access? Ask the workspace owner for the deployment&apos;s{' '}
        <span className="font-mono">APP_API_KEY</span>.
      </p>
    </div>
  )
}

export function LoginPage({
  settings,
  rootInfo,
  health,
  bootstrapping,
  error,
  allowKeylessAccess,
  onAuthenticated,
  onContinueWithoutKey,
}: LoginPageProps) {
  return (
    <div className="min-h-[100dvh] bg-[var(--color-canvas)] lg:grid lg:grid-cols-[minmax(0,1.08fr)_minmax(420px,0.92fr)]">
      <LoginShowcase
        rootInfo={rootInfo}
        health={health}
        bootstrapping={bootstrapping}
        error={error}
      />

      <main className="relative flex min-h-[100dvh] flex-col items-center justify-center px-5 py-10 sm:px-8 lg:px-10">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute right-[-8rem] top-[-8rem] h-72 w-72 rounded-full bg-emerald-200/30 blur-3xl"
        />
        <div className="relative z-10 w-full max-w-[440px]">
          <LoginForm
            key={`${settings.baseUrl}-${settings.apiKey}`}
            settings={settings}
            rootInfo={rootInfo}
            bootstrapping={bootstrapping}
            error={error}
            allowKeylessAccess={allowKeylessAccess}
            onAuthenticated={onAuthenticated}
            onContinueWithoutKey={onContinueWithoutKey}
          />
        </div>
      </main>
    </div>
  )
}
