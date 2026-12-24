import { ArrowLeft, ArrowRight, Check, CircleNotch, Eye, EyeSlash } from '@phosphor-icons/react'
import { useEffect, useRef, useState, type ChangeEvent, type FormEvent, type InputHTMLAttributes } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { AuthShell } from '../../components/auth/AuthShell'
import { WorkspacePreview } from '../../components/auth/WorkspacePreview'
import { authErrorMessage, isServerDown } from '../../lib/authErrors'
import { codeFromPaste, readSignUpPass } from '../../lib/signUpLink'
import { workspaceApi } from '../../lib/workspaceApi'
import { useAuth } from '../../state/AuthContext'

type Pass = 'activate' | 'invite' | 'owner'

const PASSES: Record<Pass, { choice: string; about: string; label: string; hint: string; missing: string }> = {
  activate: {
    choice: 'New company',
    about: 'You have an activation link',
    label: 'Activation link',
    hint: 'PayPulse is by invitation. Paste the link the PayPulse owner sent you.',
    missing: 'Paste your activation link.',
  },
  invite: {
    choice: 'Join my team',
    about: 'Your company invited you',
    label: 'Team invitation',
    hint: 'Paste the invitation your company sent you.',
    missing: 'Paste your team invitation.',
  },
  owner: {
    choice: 'Website owner',
    about: 'You run this PayPulse server',
    label: 'Server key',
    hint: 'The APP_API_KEY value from your server settings. It is used once and not saved.',
    missing: 'Enter the server key.',
  },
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
const CHANNELS = [
  { value: 'green_api', label: 'Green-API (scan a QR code)' },
  { value: 'meta', label: 'Meta Cloud API (approved sender)' },
] as const
const AI_ENGINES = [
  { value: 'groq', label: 'Groq' },
  { value: 'openai', label: 'OpenAI' },
] as const

const START = {
  pass: '',
  fullName: '',
  email: '',
  password: '',
  companyName: '',
  lendingType: LENDING_TYPES[0] as string,
  currency: 'PKR',
  whatsapp: 'green_api',
  ai: 'groq',
}
type Values = typeof START
type Errors = Partial<Record<keyof Values, string>>

const STEPS = [
  { id: 'access', name: 'Your link', title: 'How are you joining?', text: 'Choose one, then paste what you were sent.' },
  { id: 'account', name: 'Your account', title: 'Create your sign-in', text: 'You will use this email and password every day.' },
  { id: 'company', name: 'Your company', title: 'Name your workspace', text: 'Your borrowers and payments will live here.' },
] as const
type StepId = (typeof STEPS)[number]['id']

function findErrors(step: StepId, values: Values, pass: Pass): Errors {
  const errors: Errors = {}
  if (step === 'access' && !values.pass.trim()) errors.pass = PASSES[pass].missing
  if (step === 'account') {
    if (!values.fullName.trim()) errors.fullName = 'Enter your full name.'
    if (!values.email.trim()) errors.email = 'Enter your work email.'
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email.trim())) errors.email = 'This email looks incomplete. Check it and try again.'
    if (values.password.length < 8) errors.password = 'Use at least 8 characters.'
  }
  if (step === 'company' && !values.companyName.trim()) errors.companyName = 'Enter your company name.'
  return errors
}

export function OnboardingPage() {
  const navigate = useNavigate()
  const { register, config } = useAuth()
  const { hash } = useLocation()
  const [linked] = useState(() => readSignUpPass(hash))
  const [pass, setPass] = useState<Pass>(linked?.kind ?? 'activate')
  const [values, setValues] = useState<Values>({ ...START, pass: linked?.code ?? '' })
  const [errors, setErrors] = useState<Errors>({})
  // Someone who opened a link has already done the first step.
  const [stepIndex, setStepIndex] = useState(linked ? 1 : 0)
  const [hasAccount, setHasAccount] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const formRef = useRef<HTMLFormElement | null>(null)
  const moved = useRef(false)

  const joining = pass === 'invite'
  const steps = joining ? STEPS.slice(0, 2) : STEPS
  const step = steps[stepIndex]
  const isLast = stepIndex === steps.length - 1

  // The link already says who it is for, so fill that in.
  useEffect(() => {
    if (linked?.kind !== 'activate') return
    let active = true
    workspaceApi
      .checkActivation(config, linked.code)
      .then((details) => {
        if (!active) return
        setValues((current) => ({ ...current, email: details.email, companyName: current.companyName || (details.company_name ?? '') }))
        setHasAccount(details.has_account)
      })
      .catch((error: unknown) => {
        if (!active) return
        setFormError(authErrorMessage(error))
        // A sleeping server says nothing about the link, so stay on the form.
        if (!isServerDown(error)) setStepIndex(0)
      })
    return () => {
      active = false
    }
  }, [config, linked])

  useEffect(() => {
    if (moved.current) formRef.current?.querySelector<HTMLElement>('[data-first]')?.focus()
  }, [stepIndex])

  function goTo(index: number) {
    moved.current = true
    setErrors({})
    setFormError(null)
    setStepIndex(index)
  }

  function choosePass(next: Pass) {
    setPass(next)
    setValues((current) => ({ ...current, pass: next === linked?.kind ? linked.code : '' }))
    setErrors({})
    setFormError(null)
  }

  const field = (name: keyof Values) => ({
    id: `reg-${name}`,
    value: values[name],
    error: errors[name],
    onChange: (event: ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
      const { value } = event.target
      setValues((current) => ({ ...current, [name]: value }))
      setErrors((current) => ({ ...current, [name]: undefined }))
    },
  })
  const picker = (name: keyof Values) => {
    const { id, value, onChange } = field(name)
    return { id, value, onChange }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setFormError(null)
    const found = findErrors(step.id, values, pass)
    setErrors(found)
    const [firstWrong] = Object.keys(found)
    if (firstWrong) {
      document.getElementById(`reg-${firstWrong}`)?.focus()
      return
    }
    if (!isLast) {
      goTo(stepIndex + 1)
      return
    }

    setSubmitting(true)
    try {
      const code = codeFromPaste(values.pass)
      const person = { email: values.email.trim(), password: values.password, full_name: values.fullName.trim() }
      const company = {
        company_name: values.companyName.trim(),
        lending_type: values.lendingType,
        currency: values.currency,
        whatsapp_provider: values.whatsapp,
        ai_provider: values.ai,
      }
      if (joining) await register({ ...person, invite_token: code })
      else if (pass === 'owner') await register({ ...person, ...company }, values.pass.trim())
      else await register({ ...person, ...company, activation_code: code })
      navigate('/app/overview')
    } catch (error: unknown) {
      setFormError(authErrorMessage(error))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <AuthShell
      mode="signup"
      title={joining ? 'Join your team on PayPulse.' : 'Your loan book, ready in three short steps.'}
      lead="Add borrowers, review each reminder, and send only what you approve."
      aside={<WorkspacePreview company={joining ? '' : values.companyName.trim()} person={values.fullName.trim()} currency={values.currency} />}
      cardTitle={step.title}
      cardText={step.text}
      errors={formError ? [formError] : []}
    >
      <ol className="signup-steps" aria-label="Sign-up progress">
        {steps.map((item, index) => (
          <li key={item.id} className={index < stepIndex ? 'is-done' : index === stepIndex ? 'is-now' : ''} aria-current={index === stepIndex ? 'step' : undefined}>
            <span>{index < stepIndex ? <Check size={13} weight="bold" aria-hidden="true" /> : index + 1}</span>
            {item.name}
          </li>
        ))}
      </ol>

      {hasAccount ? (
        <p role="status" className="signup-notice">
          {values.email} already has an account. <Link to="/login">Sign in</Link>, open <Link to="/workspaces">Your workspaces</Link>, and
          paste this link there.
        </p>
      ) : null}

      <form ref={formRef} onSubmit={(event) => void handleSubmit(event)} noValidate>
        <div key={step.id} className="signup-fields">
          {step.id === 'access' ? (
            <>
              <fieldset className="signup-choices">
                <legend className="site-label">I am signing up as</legend>
                {(Object.keys(PASSES) as Pass[]).map((item) => (
                  <label key={item} className={pass === item ? 'is-picked' : ''}>
                    <input type="radio" name="sign-up-as" checked={pass === item} onChange={() => choosePass(item)} aria-labelledby={`as-${item}`} aria-describedby={`as-${item}-about`} />
                    <span>
                      <strong id={`as-${item}`}>{PASSES[item].choice}</strong>
                      <small id={`as-${item}-about`}>{PASSES[item].about}</small>
                    </span>
                  </label>
                ))}
              </fieldset>
              <TextField key={pass} {...field('pass')} data-first="" label={PASSES[pass].label} hint={PASSES[pass].hint} type={pass === 'owner' ? 'password' : 'text'} autoComplete="off" spellCheck={false} className="font-mono" />
            </>
          ) : null}

          {step.id === 'account' ? (
            <>
              <TextField {...field('fullName')} data-first="" label="Full name" name="full_name" autoComplete="name" />
              <TextField {...field('email')} label="Work email" name="email" type="email" inputMode="email" autoComplete="email" autoCapitalize="none" spellCheck={false} placeholder="you@company.com" />
              <div className="signup-password">
                <TextField {...field('password')} label="Password" name="new-password" type={showPassword ? 'text' : 'password'} autoComplete="new-password" hint="At least 8 characters. Use the eye to check what you typed." className="has-toggle" />
                <button type="button" onClick={() => setShowPassword((shown) => !shown)} aria-label={showPassword ? 'Hide password' : 'Show password'} aria-pressed={showPassword}>
                  {showPassword ? <EyeSlash size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
                </button>
              </div>
            </>
          ) : null}

          {step.id === 'company' ? (
            <>
              <TextField {...field('companyName')} data-first="" label="Company name" name="organization" autoComplete="organization" />
              <div className="signup-pair">
                <div>
                  <label htmlFor="reg-lendingType" className="site-label">Lending type</label>
                  <select {...picker('lendingType')} className="form-control">{LENDING_TYPES.map((type) => <option key={type}>{type}</option>)}</select>
                </div>
                <div>
                  <label htmlFor="reg-currency" className="site-label">Currency</label>
                  <select {...picker('currency')} className="form-control font-mono">{CURRENCIES.map((code) => <option key={code}>{code}</option>)}</select>
                </div>
              </div>
              <details className="signup-more">
                <summary>WhatsApp and AI choices</summary>
                <p>The usual choices are already picked. Change them only if you know you need to.</p>
                <div className="signup-pair">
                  <div>
                    <label htmlFor="reg-whatsapp" className="site-label">WhatsApp service</label>
                    <select {...picker('whatsapp')} className="form-control">{CHANNELS.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</select>
                  </div>
                  <div>
                    <label htmlFor="reg-ai" className="site-label">AI service</label>
                    <select {...picker('ai')} className="form-control">{AI_ENGINES.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</select>
                  </div>
                </div>
              </details>
            </>
          ) : null}
        </div>

        <div className="signup-actions">
          {stepIndex > 0 ? (
            <button type="button" className="btn-pill btn-pill-ghost" onClick={() => goTo(stepIndex - 1)} disabled={submitting}>
              <ArrowLeft size={16} weight="bold" aria-hidden="true" />
              <span>Back</span>
            </button>
          ) : null}
          <button type="submit" className="btn-pill btn-pill-primary" disabled={submitting} aria-busy={submitting}>
            <span>{isLast ? (joining ? 'Join workspace' : 'Create workspace') : 'Continue'}</span>
            <span className="btn-icon-nest">
              {submitting ? <CircleNotch size={16} weight="bold" className="animate-spin" /> : <ArrowRight size={16} weight="bold" />}
            </span>
          </button>
        </div>
      </form>
    </AuthShell>
  )
}

function TextField({ id, label, hint, error, className = '', ...input }: { id: string; label: string; hint?: string; error?: string } & InputHTMLAttributes<HTMLInputElement>) {
  const about = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(' ')
  return (
    <div>
      <label htmlFor={id} className="site-label">{label}</label>
      <input {...input} id={id} required aria-invalid={Boolean(error)} aria-describedby={about || undefined} className={`form-control ${className}`} />
      {hint ? <p id={`${id}-hint`} className="signup-hint">{hint}</p> : null}
      {error ? <p id={`${id}-error`} className="signup-error">{error}</p> : null}
    </div>
  )
}
