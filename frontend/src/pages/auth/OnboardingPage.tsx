import {
  ArrowUpRight,
  Buildings,
  CircleNotch,
  EnvelopeSimple,
  Eye,
  EyeSlash,
  Key,
  LockKey,
  ShieldCheck,
  User,
} from '@phosphor-icons/react'
import { useEffect, useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { ApiError } from '../../lib/api'
import { codeFromPaste, readSignUpPass } from '../../lib/signUpLink'
import { workspaceApi } from '../../lib/workspaceApi'
import { useAuth } from '../../state/AuthContext'
import { AuthShell } from '../../components/auth/AuthShell'

function getErrorMessage(error: unknown): string {
  if (error instanceof ApiError) return error.detail
  if (error instanceof Error) return error.message
  return 'Something went wrong. Please try again.'
}

type Pass = 'activate' | 'invite' | 'owner'

const PASSES: Record<Pass, { choice: string; label: string; hint: string; missing: string }> = {
  activate: {
    choice: 'New company',
    label: 'Activation link',
    hint: 'PayPulse is by invitation. Paste the link the PayPulse owner sent you.',
    missing: 'Paste your activation link.',
  },
  invite: {
    choice: 'Join my team',
    label: 'Team invitation',
    hint: 'Paste the invitation your company sent you.',
    missing: 'Paste your team invitation.',
  },
  owner: {
    choice: 'Website owner',
    label: 'Server key',
    hint: 'The APP_API_KEY value from your server settings. It is used once and not saved.',
    missing: 'Enter the server key.',
  },
}

interface FieldErrors {
  pass?: string
  fullName?: string
  email?: string
  password?: string
  confirmPassword?: string
  companyName?: string
}

const LENDING_TYPES = [
  'Microfinance & Group Loans',
  'SME & Installment Lending',
  'Consumer / Buy-Now-Pay-Later',
  'Mortgage & Housing Finance',
  'Commercial Lending',
  'Other lending operation',
] as const

const CURRENCIES = ['PKR', 'USD', 'AED', 'SAR', 'GBP', 'EUR', 'INR'] as const
const WHATSAPP_RAILS = [
  { value: 'green_api', label: 'Green-API Direct' },
  { value: 'meta', label: 'Meta Cloud API' },
] as const
const AI_ENGINES = [
  { value: 'groq', label: 'Groq' },
  { value: 'openai', label: 'OpenAI' },
  { value: 'gemini', label: 'Google Gemini (planned)' },
] as const

export function OnboardingPage() {
  const navigate = useNavigate()
  const { register, config } = useAuth()
  const { hash } = useLocation()
  const [linked] = useState(() => readSignUpPass(hash))
  const [pass, setPass] = useState<Pass>(linked?.kind ?? 'activate')
  const [passValue, setPassValue] = useState(linked?.code ?? '')
  const [hasAccount, setHasAccount] = useState(false)
  const joining = pass === 'invite'

  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)
  const [companyName, setCompanyName] = useState('')
  const [lendingType, setLendingType] = useState<string>(LENDING_TYPES[0])
  const [currency, setCurrency] = useState<string>('PKR')
  const [whatsappProvider, setWhatsappProvider] = useState<string>('green_api')
  const [aiProvider, setAiProvider] = useState<string>('groq')

  const [submitting, setSubmitting] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})

  // A link already says who it is for, so fill that in.
  useEffect(() => {
    if (linked?.kind !== 'activate') return
    let active = true
    workspaceApi
      .checkActivation(config, linked.code)
      .then((details) => {
        if (!active) return
        setEmail(details.email)
        setCompanyName((current) => current || (details.company_name ?? ''))
        setHasAccount(details.has_account)
      })
      .catch((error: unknown) => {
        if (active) setFormError(getErrorMessage(error))
      })
    return () => {
      active = false
    }
  }, [config, linked])

  function choosePass(next: Pass) {
    setPass(next)
    setPassValue(next === linked?.kind ? linked.code : '')
    setFormError(null)
    setFieldErrors({})
  }

  function validate(): FieldErrors {
    const next: FieldErrors = {}
    if (!passValue.trim()) next.pass = PASSES[pass].missing
    if (!fullName.trim()) next.fullName = 'Full name is required.'
    const trimmedEmail = email.trim()
    if (!trimmedEmail) next.email = 'Work email is required.'
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) next.email = 'Enter a valid work email address.'
    if (!password) next.password = 'Password is required.'
    else if (password.length < 8) next.password = 'Password must be at least 8 characters.'
    if (!confirmPassword) next.confirmPassword = 'Please confirm your password.'
    else if (password && confirmPassword !== password) next.confirmPassword = 'Passwords do not match.'
    if (!joining && !companyName.trim()) next.companyName = 'Company name is required.'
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
      const code = codeFromPaste(passValue)
      const person = { email: email.trim(), password, full_name: fullName.trim() }
      const company = {
        company_name: companyName.trim(),
        lending_type: lendingType,
        currency,
        whatsapp_provider: whatsappProvider,
        ai_provider: aiProvider,
      }
      if (joining) await register({ ...person, invite_token: code })
      else if (pass === 'owner') await register({ ...person, ...company }, passValue.trim())
      else await register({ ...person, ...company, activation_code: code })
      navigate('/app/overview')
    } catch (error: unknown) {
      setFormError(getErrorMessage(error))
    } finally {
      setSubmitting(false)
    }
  }

  const errorSummary = [
    fieldErrors.pass,
    fieldErrors.fullName,
    fieldErrors.email,
    fieldErrors.password,
    fieldErrors.confirmPassword,
    fieldErrors.companyName,
    formError,
  ].filter((value): value is string => Boolean(value))

  return (
    <AuthShell
      mode="signup"
      eyebrow="Workspace setup"
      title="Register your company loan dashboard."
      lead="Create a workspace for your borrowers, payments and reminders. You can invite teammates and connect WhatsApp afterwards."
      cardTitle={joining ? 'Join your team' : 'Create your workspace'}
      cardText={joining ? 'Create your account to join your company.' : 'Start with the essentials. You can change these later.'}
      errors={errorSummary}
    >
            {hasAccount ? (
              <p role="status" className="mt-5 rounded-xl border border-[var(--color-warning-border)] bg-[var(--color-warning-soft)] px-4 py-3 text-sm text-[var(--color-warning-ink)]">
                {email} already has an account. <Link to="/login" className="font-semibold underline">Sign in</Link>, open{' '}
                <Link to="/workspaces" className="font-semibold underline">Your workspaces</Link>, and paste this link there.
              </p>
            ) : null}
            <form className="mt-6 space-y-4" onSubmit={(event) => void handleSubmit(event)} noValidate>
              <fieldset>
                <legend className="site-label">I am signing up as</legend>
                <div className="mt-2 flex flex-wrap gap-2">
                  {(Object.keys(PASSES) as Pass[]).map((item) => (
                    <label
                      key={item}
                      className={`flex min-h-11 cursor-pointer items-center rounded-full border px-4 text-sm font-semibold has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-[var(--color-primary)] ${
                        pass === item
                          ? 'border-[var(--color-primary)] bg-[var(--color-primary-soft)] text-[var(--color-primary-ink)]'
                          : 'border-[var(--color-border)] text-[var(--color-ink-secondary)] hover:bg-[var(--color-surface-subtle)]'
                      }`}
                    >
                      <input type="radio" name="sign-up-as" className="sr-only" checked={pass === item} onChange={() => choosePass(item)} />
                      {PASSES[item].choice}
                    </label>
                  ))}
                </div>
              </fieldset>

              <div className="space-y-2">
                <label htmlFor="reg-pass" className="site-label">
                  <Key size={15} weight="bold" />
                  {PASSES[pass].label}
                </label>
                <input
                  key={pass}
                  id="reg-pass"
                  type={pass === 'owner' ? 'password' : 'text'}
                  autoComplete="off"
                  spellCheck={false}
                  required
                  value={passValue}
                  onChange={(event) => {
                    setPassValue(event.target.value)
                    if (fieldErrors.pass) setFieldErrors((c) => ({ ...c, pass: undefined }))
                  }}
                  aria-invalid={Boolean(fieldErrors.pass)}
                  aria-describedby={fieldErrors.pass ? 'reg-pass-hint reg-pass-error' : 'reg-pass-hint'}
                  className="form-control font-mono"
                />
                <p id="reg-pass-hint" className="text-xs leading-5 text-[var(--color-ink-muted)]">{PASSES[pass].hint}</p>
                {fieldErrors.pass && <p id="reg-pass-error" className="text-xs leading-5 text-[var(--color-danger)]">{fieldErrors.pass}</p>}
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2 sm:col-span-2">
                  <label htmlFor="reg-full-name" className="site-label">
                    <User size={15} weight="bold" />
                    Full name
                  </label>
                  <input
                    id="reg-full-name"
                    name="full_name"
                    type="text"
                    autoComplete="name"
                    required
                    value={fullName}
                    onChange={(event) => {
                      setFullName(event.target.value)
                      if (fieldErrors.fullName) setFieldErrors((c) => ({ ...c, fullName: undefined }))
                    }}
                    aria-invalid={Boolean(fieldErrors.fullName)}
                    aria-describedby={fieldErrors.fullName ? 'reg-full-name-error' : undefined}
                    placeholder="Your name"
                    className="form-control"
                  />
                  {fieldErrors.fullName && <p id="reg-full-name-error" className="text-xs leading-5 text-[var(--color-danger)]">{fieldErrors.fullName}</p>}
                </div>

                <div className="space-y-2 sm:col-span-2">
                  <label htmlFor="reg-email" className="site-label">
                    <EnvelopeSimple size={15} weight="bold" />
                    Work email
                  </label>
                  <input
                    id="reg-email"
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
                      if (fieldErrors.email) setFieldErrors((c) => ({ ...c, email: undefined }))
                    }}
                    aria-invalid={Boolean(fieldErrors.email)}
                    aria-describedby={fieldErrors.email ? 'reg-email-error' : undefined}
                    placeholder="you@company.com"
                    className="form-control"
                  />
                  {fieldErrors.email && <p id="reg-email-error" className="text-xs leading-5 text-[var(--color-danger)]">{fieldErrors.email}</p>}
                </div>

                <div className="space-y-2">
                  <label htmlFor="reg-password" className="site-label">
                    <LockKey size={15} weight="bold" />
                    Password
                  </label>
                  <div className="relative">
                    <input
                      id="reg-password"
                      name="new-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      required
                      minLength={8}
                      value={password}
                      onChange={(event) => {
                        setPassword(event.target.value)
                        if (fieldErrors.password) setFieldErrors((c) => ({ ...c, password: undefined }))
                      }}
                      aria-invalid={Boolean(fieldErrors.password)}
                      aria-describedby="reg-password-hint reg-password-error"
                      placeholder="At least 8 characters"
                      className="form-control has-toggle"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      aria-pressed={showPassword}
                      className="absolute right-1.5 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-[var(--color-ink-muted)] transition-colors hover:bg-[var(--color-surface-subtle)] hover:text-[var(--color-ink)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-primary)]"
                    >
                      {showPassword ? <EyeSlash size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                  <p id="reg-password-hint" className="text-xs leading-5 text-[var(--color-ink-muted)]">Minimum 8 characters.</p>
                  {fieldErrors.password && <p id="reg-password-error" className="text-xs leading-5 text-[var(--color-danger)]">{fieldErrors.password}</p>}
                </div>

                <div className="space-y-2">
                  <label htmlFor="reg-confirm-password" className="site-label">
                    Confirm password
                  </label>
                  <div className="relative">
                    <input
                      id="reg-confirm-password"
                      name="confirm-password"
                      type={showConfirmPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      required
                      value={confirmPassword}
                      onChange={(event) => {
                        setConfirmPassword(event.target.value)
                        if (fieldErrors.confirmPassword) setFieldErrors((c) => ({ ...c, confirmPassword: undefined }))
                      }}
                      aria-invalid={Boolean(fieldErrors.confirmPassword)}
                      aria-describedby={fieldErrors.confirmPassword ? 'reg-confirm-password-error' : undefined}
                      placeholder="Re-enter password"
                      className="form-control has-toggle"
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword((v) => !v)}
                      aria-label={showConfirmPassword ? 'Hide password confirmation' : 'Show password confirmation'}
                      aria-pressed={showConfirmPassword}
                      className="absolute right-1.5 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-[var(--color-ink-muted)] transition-colors hover:bg-[var(--color-surface-subtle)] hover:text-[var(--color-ink)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-primary)]"
                    >
                      {showConfirmPassword ? <EyeSlash size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                  {fieldErrors.confirmPassword && <p id="reg-confirm-password-error" className="text-xs leading-5 text-[var(--color-danger)]">{fieldErrors.confirmPassword}</p>}
                </div>
              </div>

              {joining ? null : <div className="border-t border-[var(--color-border)] pt-4">
                <p className="mb-4 text-xs font-semibold uppercase tracking-[0.14em] text-[var(--color-ink-muted)]">
                  Company profile
                </p>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-2 sm:col-span-2">
                    <label htmlFor="reg-company" className="site-label">
                      <Buildings size={15} weight="bold" />
                      Company name
                    </label>
                    <input
                      id="reg-company"
                      name="organization"
                      type="text"
                      autoComplete="organization"
                      required
                      value={companyName}
                      onChange={(event) => {
                        setCompanyName(event.target.value)
                        if (fieldErrors.companyName) setFieldErrors((c) => ({ ...c, companyName: undefined }))
                      }}
                      aria-invalid={Boolean(fieldErrors.companyName)}
                      aria-describedby={fieldErrors.companyName ? 'reg-company-error' : undefined}
                      placeholder="e.g. Crescent SME Finance Ltd."
                      className="form-control"
                    />
                    {fieldErrors.companyName && <p id="reg-company-error" className="text-xs leading-5 text-[var(--color-danger)]">{fieldErrors.companyName}</p>}
                  </div>

                  <div className="space-y-2">
                    <label htmlFor="reg-lending-type" className="site-label">Lending type</label>
                    <select
                      id="reg-lending-type"
                      value={lendingType}
                      onChange={(event) => setLendingType(event.target.value)}
                      className="form-control"
                    >
                      {LENDING_TYPES.map((type) => (
                        <option key={type} value={type}>{type}</option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-2">
                    <label htmlFor="reg-currency" className="site-label">Primary currency</label>
                    <select
                      id="reg-currency"
                      value={currency}
                      onChange={(event) => setCurrency(event.target.value)}
                      className="form-control font-mono"
                    >
                      {CURRENCIES.map((code) => (
                        <option key={code} value={code}>{code}</option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-2">
                    <label htmlFor="reg-whatsapp" className="site-label">Preferred WhatsApp rail</label>
                    <select
                      id="reg-whatsapp"
                      value={whatsappProvider}
                      onChange={(event) => setWhatsappProvider(event.target.value)}
                      className="form-control"
                    >
                      {WHATSAPP_RAILS.map((rail) => (
                        <option key={rail.value} value={rail.value}>{rail.label}</option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-2">
                    <label htmlFor="reg-ai" className="site-label">Preferred AI engine</label>
                    <select
                      id="reg-ai"
                      value={aiProvider}
                      onChange={(event) => setAiProvider(event.target.value)}
                      className="form-control"
                    >
                      {AI_ENGINES.map((engine) => (
                        <option key={engine.value} value={engine.value}>{engine.label}</option>
                      ))}
                    </select>
                  </div>
                </div>

                <p className="mt-4 flex items-start gap-2 rounded-lg bg-[var(--color-surface-subtle)] px-3 py-2.5 text-xs leading-5 text-[var(--color-ink-muted)]">
                  <ShieldCheck size={15} weight="bold" className="mt-0.5 shrink-0 text-[var(--color-primary)]" />
                  <span>
                    These choices are saved to your workspace. Settings shows which connections are really ready, and nothing
                    is marked live until it is.
                  </span>
                </p>
              </div>}

              <button type="submit" className="btn-pill btn-pill-primary auth-submit" disabled={submitting} aria-busy={submitting}>
                <span>{joining ? 'Join workspace' : 'Create workspace'}</span>
                <span className="btn-icon-nest">
                  {submitting ? <CircleNotch size={15} weight="bold" className="animate-spin" /> : <ArrowUpRight size={15} weight="bold" />}
                </span>
              </button>
            </form>
    </AuthShell>
  )
}
