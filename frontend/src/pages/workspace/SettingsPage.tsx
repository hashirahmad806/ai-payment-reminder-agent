import { Copy } from '@phosphor-icons/react'
import { useCallback, useState, type FormEvent } from 'react'
import { AutoRemindersCard } from '../../components/workspace/AutoRemindersCard'
import { AiConnection, WhatsAppConnection } from '../../components/workspace/ConnectionCards'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { PageHeader, WorkspaceErrorState, WorkspaceSkeletonRows } from '../../components/workspace/WorkspaceStates'
import { formatWorkspaceDate, roleLabel, titleCase } from '../../lib/formatWorkspace'
import { signUpLink } from '../../lib/signUpLink'
import { errorText, useAsyncData } from '../../lib/useAsyncData'
import { workspaceApi } from '../../lib/workspaceApi'
import { useAuth } from '../../state/AuthContext'
import type { CompanyConnections, InvitationResponse, WorkspaceSummary } from '../../types/workspace'

export function SettingsPage() {
  const { activeWorkspace } = useAuth()
  if (!activeWorkspace) return null
  return <SettingsView key={activeWorkspace.id} workspace={activeWorkspace} />
}

function SettingsView({ workspace }: { workspace: WorkspaceSummary }) {
  const { config, can } = useAuth()
  const load = useCallback(async () => {
    const [connections, people] = await Promise.all([
      workspaceApi.getConnections(config, workspace.id),
      workspaceApi.listMembers(config, workspace.id),
    ])
    return { connections, members: people.members }
  }, [config, workspace.id])
  const { data: loaded, error, reload } = useAsyncData(load, 'Unable to load settings.')
  // A save answers with the new state, so it can be shown without loading the page again.
  const [saved, setSaved] = useState<CompanyConnections | null>(null)
  const data = loaded ? { ...loaded, connections: saved ?? loaded.connections } : null

  return (
    <>
      <PageHeader eyebrow="Company settings" title="Connections and people" description={`Connections and people for ${workspace.name}.`} />
      {error && !data ? (
        <WorkspaceErrorState message={error} onRetry={reload} />
      ) : !data ? (
        <Card><WorkspaceSkeletonRows /></Card>
      ) : (
        <div className="ws-grid-2 items-start">
          <div className="ws-overview-stack">
            {data.connections.storage_warning ? (
              <p role="alert" className="ws-inline-warn">
                This server keeps its data in a temporary file, which is erased on every restart or update. Set DATABASE_URL
                to a permanent PostgreSQL database before relying on saved chats, borrowers or keys.
              </p>
            ) : null}
            <AiConnection workspaceId={workspace.id} connections={data.connections} onChange={setSaved} />
            <WhatsAppConnection workspaceId={workspace.id} connections={data.connections} onChange={setSaved} />
            <AutoRemindersCard
              workspaceId={workspace.id}
              saved={data.connections.auto_reminders ?? { enabled: false, days_before: 2 }}
              canChange={data.connections.can_change}
            />
          </div>

          <div className="ws-overview-stack">
            <Card className="ws-overview-panel">
              <h2 className="ws-section-title">Workspace</h2>
              <dl className="ws-facts mb-0!">
                <div><dt>Name</dt><dd>{workspace.name}</dd></div>
                <div><dt>Currency</dt><dd className="ws-mono">{workspace.currency}</dd></div>
                <div><dt>Lending type</dt><dd>{workspace.lending_type ? titleCase(workspace.lending_type) : 'Not set'}</dd></div>
              </dl>
            </Card>
            <Card className="ws-overview-panel">
              <h2 className="ws-section-title">People</h2>
              <ul className="mt-2">
                {data.members.map((member) => (
                  <li key={member.id} className="ws-audit-row items-center justify-between">
                    <span className="min-w-0">
                      <strong className="block truncate text-sm">{member.full_name || member.email}</strong>
                      <span className="block truncate text-xs text-[var(--color-ink-muted)]">{member.email}</span>
                    </span>
                    <span className="status-pill status-neutral">{roleLabel(member.role)}</span>
                  </li>
                ))}
              </ul>
              {can('admin') ? <InviteForm workspaceId={workspace.id} /> : null}
            </Card>
          </div>
        </div>
      )}
    </>
  )
}

function InviteForm({ workspaceId }: { workspaceId: string }) {
  const { config, can } = useAuth()
  const [email, setEmail] = useState('')
  const [role, setRole] = useState('operator')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [invitation, setInvitation] = useState<InvitationResponse | null>(null)
  const [copied, setCopied] = useState(false)
  const roles = can('owner') ? ['viewer', 'operator', 'admin', 'owner'] : ['viewer', 'operator']

  async function submit(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError(null)
    setCopied(false)
    try {
      setInvitation(await workspaceApi.createInvitation(config, workspaceId, { email: email.trim(), role }))
      setEmail('')
    } catch (caught) {
      setError(errorText(caught, 'The invitation could not be created.'))
    } finally {
      setBusy(false)
    }
  }

  async function copy(link: string) {
    try {
      await navigator.clipboard.writeText(link)
      setCopied(true)
    } catch {
      setError('Copying was blocked. Select the link and copy it yourself.')
    }
  }

  return (
    <form className="mt-5 grid gap-3 border-t border-[var(--color-border)] pt-4" onSubmit={(event) => void submit(event)}>
      <h3 className="text-sm font-bold">Invite someone</h3>
      {error ? <p role="alert" className="ws-inline-error">{error}</p> : null}
      <div className="flex flex-wrap gap-2">
        <input
          type="email"
          required
          aria-label="Email to invite"
          placeholder="name@company.com"
          className="form-control min-w-[180px] flex-1"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
        />
        <select aria-label="Role" className="form-control ws-days" value={role} onChange={(event) => setRole(event.target.value)}>
          {roles.map((item) => <option key={item} value={item}>{roleLabel(item)}</option>)}
        </select>
        <Button type="submit" loading={busy}>Create invitation</Button>
      </div>
      {invitation ? (
        <div role="status" className="ws-inline-success">
          <p>
            Send this link to {invitation.email}. PayPulse does not email it, and it is shown only once. It expires{' '}
            {formatWorkspaceDate(invitation.expires_at)}.
          </p>
          <code className="mt-2 block break-all font-mono text-xs">{signUpLink('invite', invitation.invite_token)}</code>
          <Button
            size="sm"
            variant="secondary"
            className="mt-2"
            icon={<Copy size={14} weight="bold" />}
            onClick={() => void copy(signUpLink('invite', invitation.invite_token))}
          >
            {copied ? 'Copied' : 'Copy link'}
          </Button>
        </div>
      ) : null}
    </form>
  )
}
