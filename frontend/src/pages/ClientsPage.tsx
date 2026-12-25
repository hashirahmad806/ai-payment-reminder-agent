import { Copy, LinkSimple, UsersThree } from '@phosphor-icons/react'
import { useCallback, useState, type FormEvent } from 'react'
import { ClientCompanies } from '../components/workspace/ClientCompanies'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { PageHeader, WorkspaceEmptyState, WorkspaceErrorState, WorkspaceSkeletonRows } from '../components/workspace/WorkspaceStates'
import { formatWorkspaceDate } from '../lib/formatWorkspace'
import { signUpLink } from '../lib/signUpLink'
import { errorText, useAsyncData } from '../lib/useAsyncData'
import { workspaceApi } from '../lib/workspaceApi'
import { useAuth } from '../state/AuthContext'
import type { ActivationLink, NewActivationLink } from '../types/workspace'

const STATE: Record<ActivationLink['state'], { label: string; dot: string }> = {
  waiting: { label: 'Waiting', dot: 'bg-[var(--color-warning)]' },
  used: { label: 'Joined', dot: 'bg-[var(--color-primary)]' },
  expired: { label: 'Expired', dot: 'bg-[var(--color-ink-subtle)]' },
  cancelled: { label: 'Cancelled', dot: 'bg-[var(--color-ink-subtle)]' },
}

function dateNote(link: ActivationLink): string {
  if (link.used_at) return `Joined ${formatWorkspaceDate(link.used_at)}`
  if (link.state === 'waiting') return `Works until ${formatWorkspaceDate(link.expires_at)}`
  return `Created ${formatWorkspaceDate(link.created_at)}`
}

export function ClientsPage() {
  const { user } = useAuth()
  if (!user?.is_platform_owner) {
    return (
      <Card>
        <WorkspaceEmptyState
          icon={<UsersThree size={22} weight="duotone" />}
          title="Only the website owner can open this page"
          description="Your company workspace is in the menu."
        />
      </Card>
    )
  }
  return <ClientsView />
}

function ClientsView() {
  const { config } = useAuth()
  const load = useCallback(() => workspaceApi.listActivationLinks(config), [config])
  const { data, error, reload } = useAsyncData(load, 'Unable to load client links.')
  const [cancelling, setCancelling] = useState<string | null>(null)
  const [cancelError, setCancelError] = useState<string | null>(null)

  async function cancel(link: ActivationLink) {
    setCancelling(link.id)
    setCancelError(null)
    try {
      await workspaceApi.cancelActivationLink(config, link.id)
      reload()
    } catch (caught) {
      setCancelError(errorText(caught, 'The link could not be cancelled.'))
    } finally {
      setCancelling(null)
    }
  }

  return (
    <>
      <PageHeader
        eyebrow="Website owner"
        title="Give a client access"
        description="Each client gets one private link. It lets them create their own company workspace, once."
      />
      <div className="ws-grid-2 items-start">
        <Card className="ws-overview-panel">
          <h2 className="ws-section-title">New client link</h2>
          <p className="ws-section-sub">The client must sign up with the email you enter here.</p>
          <NewLinkForm onCreated={reload} />
        </Card>
        <Card className="ws-overview-panel">
          <h2 className="ws-section-title">Client links</h2>
          {cancelError ? <p role="alert" className="ws-inline-error mt-3">{cancelError}</p> : null}
          {error && !data ? (
            <WorkspaceErrorState message={error} onRetry={reload} />
          ) : !data ? (
            <WorkspaceSkeletonRows />
          ) : data.links.length === 0 ? (
            <p className="ws-section-sub mt-2">No client links yet. Create the first one.</p>
          ) : (
            <ul className="mt-2">
              {data.links.map((link) => (
                <li key={link.id} className="ws-audit-row flex-wrap items-center justify-between">
                  <span className="min-w-0 flex-1">
                    <strong className="block truncate text-sm">{link.company_name || link.email}</strong>
                    {link.company_name ? <span className="block truncate text-sm text-[var(--color-ink-muted)]">{link.email}</span> : null}
                    <span className="block text-xs text-[var(--color-ink-muted)]">{dateNote(link)}</span>
                  </span>
                  <span className="flex shrink-0 items-center gap-2">
                    <span className="status-pill status-neutral">
                      <span className={`h-1.5 w-1.5 rounded-full ${STATE[link.state].dot}`} />
                      {STATE[link.state].label}
                    </span>
                    {link.state === 'waiting' ? (
                      <Button
                        size="sm"
                        variant="ghost"
                        loading={cancelling === link.id}
                        aria-label={`Cancel the link for ${link.email}`}
                        onClick={() => void cancel(link)}
                      >
                        Cancel
                      </Button>
                    ) : null}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
      <ClientCompanies />
    </>
  )
}

function NewLinkForm({ onCreated }: { onCreated: () => void }) {
  const { config } = useAuth()
  const [email, setEmail] = useState('')
  const [company, setCompany] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [created, setCreated] = useState<NewActivationLink | null>(null)
  const [copied, setCopied] = useState(false)
  const url = created ? signUpLink('activate', created.code) : ''

  async function submit(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError(null)
    setCopied(false)
    try {
      setCreated(await workspaceApi.createActivationLink(config, { email: email.trim(), company_name: company.trim() || undefined }))
      setEmail('')
      setCompany('')
      onCreated()
    } catch (caught) {
      setError(errorText(caught, 'The link could not be created.'))
    } finally {
      setBusy(false)
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
    } catch {
      setError('Copying was blocked. Select the link and copy it yourself.')
    }
  }

  return (
    <form className="mt-4 grid gap-4" onSubmit={(event) => void submit(event)}>
      {error ? <p role="alert" className="ws-inline-error">{error}</p> : null}
      <label className="grid gap-1.5 text-sm font-semibold">
        Client email
        <input
          type="email"
          required
          autoComplete="off"
          className="form-control"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
        />
      </label>
      <label className="grid gap-1.5 text-sm font-semibold">
        Company name (optional)
        <input
          maxLength={160}
          autoComplete="off"
          className="form-control"
          value={company}
          onChange={(event) => setCompany(event.target.value)}
        />
      </label>
      <Button type="submit" className="justify-self-start" loading={busy} icon={<LinkSimple size={16} weight="bold" />}>
        Create link
      </Button>
      {created ? (
        <div role="status" className="ws-inline-success min-w-0">
          <p className="text-sm">
            Send this link to {created.link.email}. PayPulse does not email it, and it is shown only once. It works until{' '}
            {formatWorkspaceDate(created.link.expires_at)}.
          </p>
          <code className="mt-2 block break-all font-mono text-xs">{url}</code>
          <Button size="sm" variant="secondary" className="mt-2" icon={<Copy size={14} weight="bold" />} onClick={() => void copy()}>
            {copied ? 'Copied' : 'Copy link'}
          </Button>
        </div>
      ) : null}
    </form>
  )
}
