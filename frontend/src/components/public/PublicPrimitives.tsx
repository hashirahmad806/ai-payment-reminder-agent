import { ArrowUpRight, Check } from '@phosphor-icons/react'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useReveal } from '../../lib/publicMotion'
import { PayPulseMark } from './PayPulseMark'

export type StatusTone = 'emerald' | 'warning' | 'danger' | 'info' | 'neutral'

/** Fades in on scroll. With `stagger`, its children follow one another. */
export function Reveal({
  children,
  className,
  stagger = false,
}: {
  children: ReactNode
  className?: string
  stagger?: boolean
}) {
  const ref = useReveal<HTMLDivElement>()
  return (
    <div ref={ref} className={className} data-reveal="" data-reveal-stagger={stagger ? '' : undefined}>
      {children}
    </div>
  )
}

export function Eyebrow({ children, dark = false }: { children: ReactNode; dark?: boolean }) {
  return <span className={`eyebrow-pill ${dark ? 'eyebrow-pill-dark' : ''}`}>{children}</span>
}

export function StatusPill({ tone, children }: { tone: StatusTone; children: ReactNode }) {
  return <span className={`status-pill status-${tone}`}>{children}</span>
}

export function PillLink({
  to,
  children,
  tone = 'primary',
  className = '',
}: {
  to: string
  children: ReactNode
  tone?: 'primary' | 'dark'
  className?: string
}) {
  return (
    <Link to={to} className={`btn-pill btn-pill-${tone} ${className}`}>
      <span>{children}</span>
      <span className="btn-icon-nest">
        <ArrowUpRight size={16} weight="bold" aria-hidden="true" />
      </span>
    </Link>
  )
}

export function SectionHead({
  eyebrow,
  title,
  children,
  dark = false,
}: {
  eyebrow: string
  title: string
  children: ReactNode
  dark?: boolean
}) {
  return (
    <Reveal className={`flint-section-head ${dark ? 'flint-section-head-light' : ''}`}>
      <div>
        <Eyebrow dark={dark}>{eyebrow}</Eyebrow>
        <h2 className="flint-section-title">{title}</h2>
      </div>
      <p className="flint-section-subtitle">{children}</p>
    </Reveal>
  )
}

export function PublicBrand({ className = '' }: { className?: string }) {
  return (
    <Link to="/" className={`public-nav-brand ${className}`} aria-label="PayPulse home">
      <span className="public-nav-brand-mark">
        <PayPulseMark size={34} />
      </span>
      <span className="public-nav-brand-name">PayPulse</span>
    </Link>
  )
}

export function CheckList({ items }: { items: readonly string[] }) {
  return (
    <ul className="site-check-list">
      {items.map((item) => (
        <li key={item}>
          <Check size={17} weight="bold" aria-hidden="true" />
          <span>{item}</span>
        </li>
      ))}
    </ul>
  )
}
