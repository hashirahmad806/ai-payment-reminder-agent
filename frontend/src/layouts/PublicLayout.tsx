import { ArrowRight, ArrowUpRight, Check, List, X } from '@phosphor-icons/react'
import { Suspense, useEffect, useRef, useState, type CSSProperties } from 'react'
import { Link, Outlet, useLocation } from 'react-router-dom'
import { ErrorBoundary } from '../components/ErrorBoundary'
import { PayPulseMark } from '../components/public/PayPulseMark'
import { PillLink, PublicBrand, Reveal } from '../components/public/PublicPrimitives'
import { usePageCurtain, usePointerEffects, useSmoothScroll } from '../lib/publicMotion'
import 'lenis/dist/lenis.css'
import '../styles/site.css'
import '../styles/story.css'
import '../styles/sections.css'

const YEAR = new Date().getFullYear()

const MENU_GROUPS = [
  {
    title: 'Explore',
    links: [
      { to: '/platform', label: 'How it works' },
      { to: '/solutions', label: 'Solutions' },
      { to: '/integrations', label: 'Integrations' },
      { to: '/#plans', label: 'Plans' },
    ],
  },
  {
    title: 'Company',
    links: [
      { to: '/login', label: 'Sign In' },
      { to: '/onboarding', label: 'Create Workspace' },
      { to: '/app/overview', label: 'Open Dashboard' },
    ],
  },
]

const NAV_LINKS = [
  { to: '/platform', label: 'How it works' },
  { to: '/solutions', label: 'Solutions' },
  { to: '/integrations', label: 'Integrations' },
  { to: '/#plans', label: 'Plans' },
]

const FOOTER_GROUPS = [
  {
    title: 'Product',
    links: [
      { to: '/', label: 'Overview' },
      { to: '/platform', label: 'How it works' },
      { to: '/integrations', label: 'Integrations' },
      { to: '/#plans', label: 'Plans' },
    ],
  },
  {
    title: 'Solutions',
    links: [
      { to: '/solutions?profile=microfinance', label: 'Microfinance' },
      { to: '/solutions?profile=sme', label: 'SME Credit' },
      { to: '/solutions?profile=installment', label: 'Instalment Retail' },
      { to: '/solutions?profile=trade', label: 'Trade Credit' },
    ],
  },
  {
    title: 'Company',
    links: [
      { to: '/login', label: 'Sign In' },
      { to: '/onboarding', label: 'Create Workspace' },
      { to: '/app/overview', label: 'Open Dashboard' },
    ],
  },
]

const SAFETY = [
  'A person approves every message',
  'A failed message is retried only when you choose',
  'Every send starts as a test run',
]

export function PublicLayout() {
  const { pathname, hash } = useLocation()
  const { curtainRef, onClickCapture } = usePageCurtain()
  usePointerEffects()
  useSmoothScroll(pathname)

  const [menuOpen, setMenuOpen] = useState(false)
  // The menu belongs to the page it was opened on, so any page change closes it.
  const [menuPath, setMenuPath] = useState(pathname)
  if (menuPath !== pathname) {
    setMenuPath(pathname)
    setMenuOpen(false)
  }
  const triggerRef = useRef<HTMLButtonElement | null>(null)
  const isAuth = pathname === '/login' || pathname === '/onboarding'

  function closeMenu() {
    setMenuOpen(false)
    triggerRef.current?.focus()
  }

  useEffect(() => {
    if (!hash) return
    // The page may still be loading, so look for the target for a moment.
    let tries = 0
    const timer = window.setInterval(() => {
      const target = document.getElementById(hash.slice(1))
      target?.scrollIntoView()
      if (target || ++tries > 40) window.clearInterval(timer)
    }, 50)
    return () => window.clearInterval(timer)
  }, [pathname, hash])

  return (
    <div className="site-shell" onClickCapture={onClickCapture}>
      <a className="site-skip-link" href="#main-content">
        Skip to content
      </a>
      <div className="scroll-progress" aria-hidden="true" />

      <header className="public-nav-wrapper">
        <nav className="public-nav-pill" aria-label="Primary navigation">
          <PublicBrand />
          <div className="public-nav-links">
            {NAV_LINKS.map((link) => (
              <Link key={link.to} to={link.to} aria-current={pathname === link.to ? 'page' : undefined}>{link.label}</Link>
            ))}
          </div>
          <NavActions />
          <button
            ref={triggerRef}
            type="button"
            className="nav-menu-trigger"
            aria-haspopup="dialog"
            aria-expanded={menuOpen}
            aria-label="Open navigation menu"
            onClick={() => setMenuOpen(true)}
          >
            <List size={19} weight="bold" aria-hidden="true" />
            <span>Menu</span>
          </button>
        </nav>
      </header>

      {menuOpen ? <PublicMenu pathname={pathname} onClose={closeMenu} /> : null}

      <main id="main-content" tabIndex={-1} className="site-main">
        <ErrorBoundary resetKey={pathname}>
          <Suspense fallback={<div className="min-h-[100dvh]" />}>
            <Outlet />
          </Suspense>
        </ErrorBoundary>
      </main>

      {isAuth ? null : <><ClosingCall /><PublicFooter /></>}
      <div ref={curtainRef} className="page-transition-curtain" aria-hidden="true">
        <PayPulseMark size={64} />
      </div>
    </div>
  )
}

function NavActions() {
  return (
    <div className="nav-actions-row public-nav-actions">
      <Link to="/login" className="nav-signin-btn">
        Sign In
      </Link>
      <PillLink to="/onboarding" className="public-nav-cta">
        Get Started
      </PillLink>
    </div>
  )
}

function PublicMenu({ pathname, onClose }: { pathname: string; onClose: () => void }) {
  const panelRef = useRef<HTMLElement | null>(null)
  const closeRef = useRef<HTMLButtonElement | null>(null)

  useEffect(() => {
    closeRef.current?.focus()
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = previous
    }
  }, [])

  function onKeyDown(event: React.KeyboardEvent) {
    if (event.key === 'Escape') {
      onClose()
      return
    }
    if (event.key !== 'Tab') return
    const items = panelRef.current?.querySelectorAll<HTMLElement>('a[href], button')
    if (!items?.length) return
    const first = items[0]
    const last = items[items.length - 1]
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault()
      last.focus()
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault()
      first.focus()
    }
  }

  // Page changes close the menu in the layout; links to a part of this page close it here.
  function onLink(to: string) {
    if (to.split('#')[0] === pathname) onClose()
  }

  return (
    <div className="public-menu-overlay open" data-lenis-prevent onKeyDown={onKeyDown}>
      <section ref={panelRef} className="public-menu-panel" role="dialog" aria-modal="true" aria-label="PayPulse navigation">
        <header className="public-menu-header">
          <PublicBrand className="public-menu-brand" />
          <NavActions />
          <button
            ref={closeRef}
            type="button"
            className="nav-menu-trigger public-menu-close"
            aria-label="Close navigation menu"
            onClick={onClose}
          >
            <X size={19} weight="bold" aria-hidden="true" />
            <span>Close</span>
          </button>
        </header>

        <div className="public-menu-content">
          <div className="public-menu-link-groups">
            {MENU_GROUPS.map((group) => (
              <nav key={group.title} className="public-menu-link-group" aria-label={group.title}>
                <h2 className="public-menu-section-label">{group.title}</h2>
                {group.links.map((link, index) => {
                  const current = pathname === link.to
                  return (
                    <Link
                      key={link.to}
                      to={link.to}
                      className={`public-menu-link ${current ? 'is-current' : ''}`}
                      aria-current={current ? 'page' : undefined}
                      onClick={() => onLink(link.to)}
                      style={{ '--menu-order': index } as CSSProperties}
                    >
                      <span>{link.label}</span>
                      <span className="public-menu-link-icon">
                        <ArrowUpRight size={17} weight="bold" aria-hidden="true" />
                      </span>
                    </Link>
                  )
                })}
              </nav>
            ))}
          </div>

          <aside className="public-menu-feature">
            <div className="public-menu-feature-top">
              <span>PayPulse Agent</span>
              <span className="public-menu-feature-status">
                <span /> Human-gated
              </span>
            </div>
            <div className="public-menu-feature-visual" aria-hidden="true">
              <span className="public-menu-orbit public-menu-orbit-wide" />
              <span className="public-menu-orbit public-menu-orbit-tight" />
              <span className="public-menu-feature-mark">
                <PayPulseMark size={58} />
              </span>
            </div>
            <h3>Every reminder stays under human control.</h3>
            <p>The agent finds dues and drafts messages. Your team approves before WhatsApp sends.</p>
            <Link to="/platform" className="public-menu-feature-link">
              <span>See how it works</span>
              <ArrowRight size={17} weight="bold" aria-hidden="true" />
            </Link>
          </aside>
        </div>
      </section>
    </div>
  )
}

function ClosingCall() {
  return (
    <section className="closing">
      <Reveal className="container-editorial closing-inner">
        <h2>Give PayPulse the returns. <span>Keep the final say.</span></h2>
        <div>
          <p>Add your borrowers, choose your WhatsApp channel and review your first draft.</p>
          <PillLink to="/onboarding">Get Started</PillLink>
        </div>
      </Reveal>
    </section>
  )
}

function PublicFooter() {
  return (
    <footer className="site-footer">
      <div className="container-editorial">
        <div className="foot-top">
          <div className="foot-brand">
            <span className="site-footer-brand"><PayPulseMark size={40} /> PayPulse</span>
            <p>Loan reminders on WhatsApp that your team approves first.</p>
          </div>
          <nav className="foot-nav" aria-label="Footer navigation">
            {FOOTER_GROUPS.map((group) => (
              <div key={group.title}>
                <h2>{group.title}</h2>
                {group.links.map((link) => <Link key={link.label} className="footer-link" to={link.to}>{link.label}</Link>)}
              </div>
            ))}
          </nav>
        </div>
        <ul className="foot-rules" aria-label="Safety rules">
          {SAFETY.map((rule) => <li key={rule}><Check size={15} weight="bold" aria-hidden="true" /> {rule}</li>)}
        </ul>
        <Reveal className="foot-wordmark-band">
          <span className="foot-wordmark" aria-hidden="true">PayPulse</span>
        </Reveal>
        <p className="foot-legal">© {YEAR} PayPulse</p>
      </div>
    </footer>
  )
}
