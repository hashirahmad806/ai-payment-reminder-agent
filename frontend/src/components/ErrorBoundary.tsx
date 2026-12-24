import { ArrowClockwise, WarningCircle } from '@phosphor-icons/react'
import { Component, type ErrorInfo, type ReactNode } from 'react'
import { isOutdatedPageError } from '../lib/pageErrors'
import { Button } from './ui/Button'

interface Props {
  /** A new value (the page address) clears the error, so moving to another page recovers. */
  resetKey: string
  children: ReactNode
}

interface State {
  error: unknown
  failed: boolean
  resetKey: string
}

/** Keeps one broken page from blanking the whole app. */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null, failed: false, resetKey: this.props.resetKey }

  static getDerivedStateFromError(error: unknown): Partial<State> {
    return { error, failed: true }
  }

  static getDerivedStateFromProps(props: Props, state: State): Partial<State> | null {
    return props.resetKey === state.resetKey ? null : { error: null, failed: false, resetKey: props.resetKey }
  }

  componentDidCatch(error: unknown, info: ErrorInfo) {
    console.error('A page stopped working', error, info.componentStack)
  }

  render() {
    if (!this.state.failed) return this.props.children
    const outdated = isOutdatedPageError(this.state.error)
    return (
      <section role="alert" className="crash-screen">
        <span className="crash-screen-icon"><WarningCircle size={26} weight="duotone" aria-hidden="true" /></span>
        <h2>{outdated ? 'PayPulse could not load this page' : 'This page stopped working'}</h2>
        <p>
          {outdated
            ? 'There may be a newer version, or your connection dropped. Reload to continue.'
            : 'Your saved records are not affected. Reload to try again, or open another page.'}
        </p>
        <div>
          <Button icon={<ArrowClockwise size={15} weight="bold" />} onClick={() => window.location.reload()}>
            Reload page
          </Button>
          <a href="/" className="btn-secondary-link">Go to homepage</a>
        </div>
      </section>
    )
  }
}
