import { WarningCircle } from '@phosphor-icons/react'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { PayPulseMark } from '../public/PayPulseMark'

const MODES = [
  { id: 'signin', to: '/login', label: 'Sign in' },
  { id: 'signup', to: '/onboarding', label: 'Sign up' },
] as const

export function AuthShell({
  mode,
  title,
  lead,
  aside,
  cardTitle,
  cardText,
  errors,
  children,
}: {
  mode: (typeof MODES)[number]['id']
  title: string
  lead: string
  aside: ReactNode
  cardTitle: string
  cardText: string
  errors: string[]
  children: ReactNode
}) {
  return (
    <div className="auth-page">
      <div className={`container-editorial auth-split-shell auth-${mode === 'signin' ? 'login' : 'onboarding'}`}>
        <div className="auth-intro">
          <h1 className="hero-title">{title}</h1>
          <p className="hero-lead">{lead}</p>
          {aside}
        </div>

        <section className="bezel-outer auth-card" aria-labelledby="auth-card-title">
          <div className="bezel-inner">
            <div className="auth-card-heading">
              <div>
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
                  <strong>That did not work</strong>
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
