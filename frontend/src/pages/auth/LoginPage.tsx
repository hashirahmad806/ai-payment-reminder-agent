import {
  ArrowUpRight,
  CircleNotch,
  EnvelopeSimple,
  Eye,
  EyeSlash,
  GoogleLogo,
  Key,
  Ticket,
} from '@phosphor-icons/react'
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { ApiError } from '../../lib/api'
import { workspaceApi } from '../../lib/workspaceApi'
import type { ProvidersResponse } from '../../types/workspace'
import { codeFromPaste } from '../../lib/signUpLink'
import { useAuth } from '../../state/AuthContext'
import { Button } from '../../components/ui/Button'
import { AuthShell } from '../../components/auth/AuthShell'

declare global {
  interface Window {
    google?: {
      accounts?: {
        id?: {
          initialize: (config: {
            client_id: string
            callback: (response: { credential?: string }) => void
            ux_mode?: 'popup'
            context?: 'signin' | 'signup'
          }) => void
          renderButton: (
            parent: HTMLElement,
            options: {
              theme?: 'outline' | 'filled_blue' | 'filled_black'
              size?: 'large' | 'medium' | 'small'
              shape?: 'rectangular' | 'pill'
              text?: 'signin_with' | 'continue_with'
              width?: number
            },
          ) => void
        }
      }
    }
  }
}

const GOOGLE_SCRIPT_SRC = 'https://accounts.google.com/gsi/client'

function loadGoogleScript(): Promise<void> {
  if (window.google?.accounts?.id) return Promise.resolve()
  const existing = document.querySelector<HTMLScriptElement>(`script[src="${GOOGLE_SCRIPT_SRC}"]`)
  if (existing) {
    return new Promise((resolve, reject) => {
      existing.addEventListener('load', () => resolve(), { once: true })
      existing.addEventListener('error', () => reject(new Error('Google script failed to load.')), {
        once: true,
      })
    })
  }
  return new Promise((resolve, reject) => {
    const script = document.createElement('script')
    script.src = GOOGLE_SCRIPT_SRC
    script.async = true
    script.defer = true
    script.onload = () => resolve()
    script.onerror = () => reject(new Error('Google script failed to load.'))
    document.head.appendChild(script)
  })
}

function getErrorMessage(error: unknown): string {
  if (error instanceof ApiError) return error.detail
  if (error instanceof Error) return error.message
  return 'Something went wrong. Please try again.'
}

interface FieldErrors {
  email?: string
  password?: string
  inviteToken?: string
}

export function LoginPage() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const { login, google, acceptInvitation, config: connectionSettings, error: sessionNotice } = useAuth()
  // Someone sent here from a page goes back to it after signing in.
  const from = (useLocation().state as { from?: string } | null)?.from
  const destination = from?.startsWith('/app/') ? from : '/app/overview'

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [inviteToken, setInviteToken] = useState(() => searchParams.get('invite')?.trim() ?? '')
  const [showInvite, setShowInvite] = useState(() => Boolean(searchParams.get('invite')?.trim()))

  const [providers, setProviders] = useState<ProvidersResponse | null>(null)
  const [providersError, setProvidersError] = useState<string | null>(null)
  const [loadingProviders, setLoadingProviders] = useState(true)

  const [submitting, setSubmitting] = useState(false)
  const [googleSubmitting, setGoogleSubmitting] = useState(false)
  const [inviteSubmitting, setInviteSubmitting] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})

  const googleButtonRef = useRef<HTMLDivElement | null>(null)
  const googleReadyClientId = providers?.google.enabled ? providers.google.client_id : null

  useEffect(() => {
    let active = true
    workspaceApi
      .getProviders(connectionSettings)
      .then((response) => {
        if (!active) return
        setProviders(response)
        setProvidersError(null)
      })
      .catch((error: unknown) => {
        if (!active) return
        setProvidersError(getErrorMessage(error))
        setProviders({
          google: { enabled: false, client_id: null },
          password: { enabled: true },
        })
      })
      .finally(() => {
        if (active) setLoadingProviders(false)
      })
    return () => {
      active = false
    }
  }, [connectionSettings])

  useEffect(() => {
    if (!googleReadyClientId || !googleButtonRef.current) return
    let cancelled = false
    const container = googleButtonRef.current
    container.innerHTML = ''

    void loadGoogleScript()
      .then(() => {
        if (cancelled || !window.google?.accounts?.id || !googleButtonRef.current) return
        window.google.accounts.id.initialize({
          client_id: googleReadyClientId,
          callback: (response) => {
            const idToken = response.credential
            if (!idToken) {
              setFormError('Google sign-in did not return a credential. Please try again.')
              return
            }
            setFormError(null)
            setGoogleSubmitting(true)
            void google(idToken, inviteToken.trim() || undefined)
              .then(() => navigate(destination))
              .catch((error: unknown) => setFormError(getErrorMessage(error)))
              .finally(() => setGoogleSubmitting(false))
          },
          ux_mode: 'popup',
          context: 'signin',
        })
        const width = Math.min(420, Math.floor(container.getBoundingClientRect().width || 420))
        window.google.accounts.id.renderButton(container, {
          theme: 'outline',
          size: 'large',
          shape: 'rectangular',
          text: 'continue_with',
          width,
        })
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setFormError(getErrorMessage(error))
        }
      })

    return () => {
      cancelled = true
      container.innerHTML = ''
    }
  }, [destination, google, googleReadyClientId, inviteToken, navigate])

  const inviteFromQuery = useMemo(() => searchParams.get('invite')?.trim() ?? '', [searchParams])

  function validate(): FieldErrors {
    const next: FieldErrors = {}
    const trimmedEmail = email.trim()
    if (!trimmedEmail) next.email = 'Work email is required.'
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) next.email = 'Enter a valid work email address.'
    if (!password) next.password = 'Password is required.'
    return next
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setFormError(null)
    const nextErrors = validate()
    setFieldErrors(nextErrors)
    if (Object.keys(nextErrors).length > 0) return

    setSubmitting(true)
    try {
      await login(email.trim(), password)
      navigate(destination)
    } catch (error: unknown) {
      setFormError(getErrorMessage(error))
    } finally {
      setSubmitting(false)
    }
  }

  async function handleAcceptInvite() {
    const token = inviteToken.trim()
    if (!token) {
      setFieldErrors((current) => ({ ...current, inviteToken: 'Paste an invitation token to continue.' }))
      return
    }
    setFieldErrors((current) => ({ ...current, inviteToken: undefined }))
    setFormError(null)
    setInviteSubmitting(true)
    try {
      await acceptInvitation(codeFromPaste(token))
      navigate(destination)
    } catch (error: unknown) {
      setFormError(getErrorMessage(error))
    } finally {
      setInviteSubmitting(false)
    }
  }

  const errorSummary = [fieldErrors.email, fieldErrors.password, fieldErrors.inviteToken, formError].filter(
    (value): value is string => Boolean(value),
  )
  const googleEnabled = Boolean(providers?.google.enabled && providers.google.client_id)

  return (
    <AuthShell
      mode="signin"
      eyebrow="Company workspace"
      title="Sign in to your company recovery workspace."
      lead="Keep borrowers, payments, reminders and delivery history together in a workspace built for your lending team."
      cardTitle="Welcome back"
      cardText="Use your work email and password to continue."
      errors={errorSummary}
    >
            {sessionNotice && !formError ? (
              <p role="status" className="mt-5 rounded-xl border border-[var(--color-warning-border)] bg-[var(--color-warning-soft)] px-4 py-3 text-sm text-[var(--color-warning-ink)]">
                {sessionNotice}
              </p>
            ) : null}
            <form className="mt-6 space-y-4" onSubmit={(event) => void handleSubmit(event)} noValidate>
              <div className="space-y-2">
                <label htmlFor="login-email" className="site-label">
                  <EnvelopeSimple size={15} weight="bold" />
                  Work email
                </label>
                <input
                  id="login-email"
                  name="email"
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  autoCapitalize="none"
                  spellCheck={false}
                  required
                  value={email}
                  onChange={(event) => {
                    setEmail(event.target.value)
                    if (fieldErrors.email) setFieldErrors((current) => ({ ...current, email: undefined }))
                  }}
                  aria-invalid={Boolean(fieldErrors.email)}
                  aria-describedby={fieldErrors.email ? 'login-email-error' : undefined}
                  placeholder="you@company.com"
                  className="form-control"
                />
                {fieldErrors.email && (
                  <p id="login-email-error" className="text-xs leading-5 text-[var(--color-danger)]">
                    {fieldErrors.email}
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <label htmlFor="login-password" className="site-label">
                  <Key size={15} weight="bold" />
                  Password
                </label>
                <div className="relative">
                  <input
                    id="login-password"
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(event) => {
                      setPassword(event.target.value)
                      if (fieldErrors.password) setFieldErrors((current) => ({ ...current, password: undefined }))
                    }}
                    aria-invalid={Boolean(fieldErrors.password)}
                    aria-describedby={fieldErrors.password ? 'login-password-error' : undefined}
                    placeholder="Enter your password"
                    className="form-control has-toggle"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((value) => !value)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    aria-pressed={showPassword}
                    className="absolute right-1.5 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-[var(--color-ink-muted)] transition-colors hover:bg-[var(--color-surface-subtle)] hover:text-[var(--color-ink)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-primary)]"
                  >
                    {showPassword ? <EyeSlash size={16} /> : <Eye size={16} />}
                  </button>
                </div>
                {fieldErrors.password && (
                  <p id="login-password-error" className="text-xs leading-5 text-[var(--color-danger)]">
                    {fieldErrors.password}
                  </p>
                )}
              </div>

              <button type="submit" className="btn-pill btn-pill-primary auth-submit" disabled={submitting || googleSubmitting || inviteSubmitting} aria-busy={submitting}>
                <span>Sign in</span>
                <span className="btn-icon-nest">
                  {submitting ? <CircleNotch size={15} weight="bold" className="animate-spin" /> : <ArrowUpRight size={15} weight="bold" />}
                </span>
              </button>
            </form>

            <div className="my-6 flex items-center gap-3" aria-hidden="true">
              <span className="h-px flex-1 bg-[var(--color-border)]" />
              <span className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--color-ink-subtle)]">
                Or continue with
              </span>
              <span className="h-px flex-1 bg-[var(--color-border)]" />
            </div>

            <div className="space-y-3">
              {loadingProviders ? (
                <div className="flex h-11 items-center justify-center rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-subtle)] text-xs text-[var(--color-ink-muted)]">
                  Checking sign-in options…
                </div>
              ) : googleEnabled ? (
                <div className="space-y-2">
                  <div ref={googleButtonRef} className="min-h-[44px] w-full overflow-hidden rounded-xl [&>div]:w-full" />
                  {googleSubmitting && (
                    <p className="text-xs text-[var(--color-ink-muted)]" aria-live="polite">
                      Verifying your Google account…
                    </p>
                  )}
                </div>
              ) : (
                <div className="rounded-xl border border-dashed border-[var(--color-border-strong)] bg-[var(--color-surface-subtle)] px-4 py-3">
                  <div className="flex items-start gap-3">
                    <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--color-surface)] text-[var(--color-ink-muted)] ring-1 ring-[var(--color-border)]">
                      <GoogleLogo size={16} weight="bold" />
                    </span>
                    <div>
                      <p className="text-xs font-semibold text-[var(--color-ink-secondary)]">
                        Google Sign-In is not configured on this deployment
                      </p>
                      <p className="mt-1 text-xs leading-5 text-[var(--color-ink-muted)]">
                        Use email and password for now. An administrator can enable Google OAuth by configuring the server
                        Google client ID.
                      </p>
                      {providersError && (
                        <p className="mt-1 text-xs leading-5 text-[var(--color-ink-subtle)]">
                          Provider status could not be confirmed: {providersError}
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="mt-6 border-t border-[var(--color-border)] pt-5">
              <button
                type="button"
                onClick={() => setShowInvite((value) => !value)}
                className="inline-flex min-h-10 items-center gap-2 text-sm font-semibold text-[var(--color-ink-secondary)] transition-colors hover:text-[var(--color-ink)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-primary)]"
                aria-expanded={showInvite}
                aria-controls="invite-panel"
              >
                <Ticket size={15} weight="bold" className="text-[var(--color-primary)]" />
                Have a team invitation?
              </button>

              {showInvite && (
                <div id="invite-panel" className="mt-3 space-y-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-subtle)]/60 p-3.5">
                  <label htmlFor="invite-token" className="site-label">
                    Invitation link
                  </label>
                  <input
                    id="invite-token"
                    name="invite_token"
                    type="text"
                    value={inviteToken}
                    onChange={(event) => {
                      setInviteToken(event.target.value)
                      if (fieldErrors.inviteToken) setFieldErrors((current) => ({ ...current, inviteToken: undefined }))
                    }}
                    placeholder="Paste the link you were sent"
                    autoComplete="off"
                    spellCheck={false}
                    aria-invalid={Boolean(fieldErrors.inviteToken)}
                    aria-describedby={fieldErrors.inviteToken ? 'invite-token-error' : undefined}
                    className="form-control font-mono"
                  />
                  {fieldErrors.inviteToken && (
                    <p id="invite-token-error" className="text-xs leading-5 text-[var(--color-danger)]">
                      {fieldErrors.inviteToken}
                    </p>
                  )}
                  {inviteFromQuery && inviteToken.trim() === inviteFromQuery && (
                    <p className="text-xs leading-5 text-[var(--color-primary-ink)]">
                      Invitation found in your link.
                    </p>
                  )}
                  <div className="flex flex-wrap items-center gap-3">
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      loading={inviteSubmitting}
                      disabled={submitting || googleSubmitting}
                      onClick={() => void handleAcceptInvite()}
                    >
                      Accept invitation
                    </Button>
                    <p className="text-xs leading-5 text-[var(--color-ink-muted)]">
                      Sign in first, then accept. New here?{' '}
                      <Link className="font-semibold text-[var(--color-primary-ink)] underline" to={`/onboarding#invite=${encodeURIComponent(codeFromPaste(inviteToken))}`}>
                        Create your account
                      </Link>
                    </p>
                  </div>
                </div>
              )}
            </div>
    </AuthShell>
  )
}
