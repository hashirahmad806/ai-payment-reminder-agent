import { Buildings, ChatCircleDots, ShieldCheck, WarningCircle } from '@phosphor-icons/react'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { PayPulseMark } from '../public/PayPulseMark'
import { Eyebrow } from '../public/PublicPrimitives'

const BENEFITS = [
  { icon: Buildings, title: 'Separate company data', text: 'Borrowers and settings stay inside your workspace.' },
  { icon: ShieldCheck, title: 'Approval before sending', text: 'Your team checks the recipient, amount and message.' },
  { icon: ChatCircleDots, title: 'Clear delivery history', text: 'See what was sent, delivered, read or failed.' },
]

const FIRST_STEPS = ['Add a borrower and a payment', 'Review the reminder draft', 'Do a test run, then send']

const MODES = [
  { id: 'signin', to: '/login', label: 'Sign in' },
  { id: 'signup', to: '/onboarding', label: 'Create workspace' },
] as const

export function AuthShell({
  mode,
  eyebrow,
  title,
  lead,
  cardTitle,
  cardText,
  errors,
  children,
}: {
  mode: (typeof MODES)[number]['id']
  eyebrow: string
  title: string
  lead: string
  cardTitle: string
  cardText: string
  errors: string[]
  children: ReactNode
}) {
  return (
    <div className="auth-page">
      <div className={`container-editorial auth-split-shell auth-${mode === 'signin' ? 'login' : 'onboarding'}`}>
        <div className="auth-intro">
          <Eyebrow>{eyebrow}</Eyebrow>
          <h1 className="hero-title">{title}</h1>
          <p className="hero-lead">{lead}</p>
          <div className="auth-benefit-list">
            {BENEFITS.map(({ icon: Icon, title: name, text }) => (
              <div key={name}>
                <Icon size={18} weight="bold" aria-hidden="true" />
                <span><strong>{name}</strong><small>{text}</small></span>
              </div>
            ))}
          </div>
          <div className="auth-sample-workspaces">
            <div className="auth-sample-heading">
              <strong>Your first reminder</strong>
              <span>Three steps</span>
            </div>
            <ol className="auth-first-steps">
              {FIRST_STEPS.map((step, index) => (
                <li key={step}><span className="font-mono">0{index + 1}</span>{step}</li>
              ))}
            </ol>
          </div>
        </div>

        <section className="bezel-outer auth-card" aria-labelledby="auth-card-title">
          <div className="bezel-inner">
            <div className="auth-card-heading">
              <div>
                <span className="auth-card-kicker">PAYPULSE WORKSPACE</span>
                <h2 id="auth-card-title">{cardTitle}</h2>
                <p>{cardText}</p>
              </div>
              <span className="auth-card-mark"><PayPulseMark size={38} /></span>
            </div>
            <nav className="auth-mode-switch" aria-label="Account">
              {MODES.map((item) => (
                <Link key={item.id} to={item.to} className={item.id === mode ? 'is-active' : ''} aria-current={item.id === mode ? 'page' : undefined}>
                  {item.label}
                </Link>
              ))}
            </nav>
            {errors.length > 0 ? (
              <div role="alert" className="auth-errors">
                <WarningCircle size={17} weight="fill" aria-hidden="true" />
                <div>
                  <strong>Please fix the following:</strong>
                  <ul>{errors.map((message) => <li key={message}>{message}</li>)}</ul>
                </div>
              </div>
            ) : null}
            {children}
          </div>
        </section>
      </div>
    </div>
  )
}
