import { Copy } from '@phosphor-icons/react'
import { useState, type FormEvent } from 'react'
import { formatWorkspaceDate, roleLabel } from '../../lib/formatWorkspace'
import { signUpLink } from '../../lib/signUpLink'
import { errorText } from '../../lib/useAsyncData'
import { workspaceApi } from '../../lib/workspaceApi'
import { useAuth } from '../../state/AuthContext'
import type { InvitationResponse, MemberRecord, PendingInvitation } from '../../types/workspace'
import { Button } from '../ui/Button'
import { Card } from '../ui/Card'

const CAN_DO: Record<string, string> = {
  owner: 'Everything, including other owners and admins',
  admin: 'Settings, and inviting or removing operators and viewers',
  operator: 'Borrowers, reminders and surveys',
  viewer: 'Can look, but not change anything',
}

interface TeamCardProps {
  workspaceId: string
  members: MemberRecord[]
  invitations: PendingInvitation[]
  onChange: () => void
}

export function TeamCard({ workspaceId, members, invitations, onChange }: TeamCardProps) {
  const { config, can, user } = useAuth()
  const [confirming, setConfirming] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  // The list is in joining order, so the first person is the one who created the company.
  const creatorId = members[0]?.id
  const mayManage = (role: string) => can('owner') || (can('admin') && role !== 'owner' && role !== 'admin')

  async function run(id: string, action: () => Promise<unknown>, fallback: string) {
    setBusy(id)
    setError(null)
    try {
      await action()
      setConfirming(null)
      onChange()
    } catch (caught) {
      setError(errorText(caught, fallback))
    } finally {
      setBusy(null)
    }
  }

  return (
    <Card className="ws-overview-panel">
      <h2 className="ws-section-title">Your team</h2>
      <p className="ws-section-sub">Who works in this company, and what each person can do.</p>
      {error ? <p role="alert" className="ws-inline-error mt-3">{error}</p> : null}
      <ul className="mt-2">
        {members.map((member) => (
          <li key={member.id} className="ws-audit-row flex-wrap items-center justify-between">
            <span className="min-w-0 flex-1">
              <strong className="block truncate text-sm">
                {member.full_name || member.email}
                {member.id === user?.id ? ' (you)' : ''}
              </strong>
              <span className="block truncate text-xs text-[var(--color-ink-muted)]">{member.email}</span>
              <span className="block text-xs text-[var(--color-ink-muted)]">
                {CAN_DO[member.role]} · Joined {formatWorkspaceDate(member.joined_at)}
              </span>
            </span>
            <span className="flex shrink-0 items-center gap-2">
              <span className="status-pill status-neutral">{roleLabel(member.role)}</span>
              {member.id !== user?.id && member.id !== creatorId && mayManage(member.role) ? (
                <Button
                  size="sm"
                  variant={confirming === member.id ? 'danger' : 'ghost'}
                  loading={busy === member.id}
                  aria-label={`${confirming === member.id ? 'Confirm removing' : 'Remove'} ${member.email}`}
                  onClick={() =>
                    confirming === member.id
                      ? void run(member.id, () => workspaceApi.removeMember(config, workspaceId, member.id), 'That person could not be removed.')
                      : setConfirming(member.id)
                  }
                >
                  {confirming === member.id ? 'Confirm remove' : 'Remove'}
                </Button>
              ) : null}
            </span>
          </li>
        ))}
      </ul>

      {invitations.length > 0 ? (
        <>
          <h3 className="mt-4 text-sm font-bold">Invited, not joined yet</h3>
          <ul>
            {invitations.map((invitation) => (
              <li key={invitation.id} className="ws-audit-row flex-wrap items-center justify-between">
                <span className="min-w-0 flex-1">
                  <strong className="block truncate text-sm">{invitation.email}</strong>
                  <span className="block text-xs text-[var(--color-ink-muted)]">
                    {roleLabel(invitation.role)} · {invitation.expired ? 'Expired' : 'Expires'}{' '}
                    {formatWorkspaceDate(invitation.expires_at)}
                  </span>
                </span>
                {mayManage(invitation.role) ? (
                  <Button
                    size="sm"
                    variant="ghost"
                    loading={busy === invitation.id}
                    aria-label={`Cancel the invitation for ${invitation.email}`}
                    onClick={() =>
                      void run(invitation.id, () => workspaceApi.cancelInvitation(config, workspaceId, invitation.id), 'The invitation could not be cancelled.')
                    }
                  >
                    Cancel
                  </Button>
                ) : null}
              </li>
            ))}
          </ul>
        </>
      ) : null}

      {can('admin') ? <InviteForm workspaceId={workspaceId} onCreated={onChange} /> : null}
    </Card>
  )
}

function InviteForm({ workspaceId, onCreated }: { workspaceId: string; onCreated: () => void }) {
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
      onCreated()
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
