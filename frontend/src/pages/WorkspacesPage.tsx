import { ArrowRight, Buildings, Plus, ShieldCheck } from '@phosphor-icons/react'
import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { codeFromPaste } from '../lib/signUpLink'
import { workspaceApi } from '../lib/workspaceApi'
import { useAuth } from '../state/AuthContext'

function formatRole(role: string): string {
  return role.charAt(0).toUpperCase() + role.slice(1)
}

export function WorkspacesPage() {
  const auth = useAuth()
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [form, setForm] = useState({
    name: '',
    lending_type: 'microfinance',
    currency: 'PKR',
  })
  const [inviteToken, setInviteToken] = useState('')
  const [activationCode, setActivationCode] = useState('')
  const isOwner = auth.user?.is_platform_owner === true

  function openWorkspace(id: string) {
    auth.setActiveWorkspaceId(id)
    navigate('/app/overview')
  }

  async function handleCreate(event: FormEvent) {
    event.preventDefault()
    setError(null)
    setBusy(true)
    try {
      const response = await workspaceApi.createWorkspace(auth.config, {
        name: form.name.trim(),
        ...(isOwner ? {} : { activation_code: codeFromPaste(activationCode) }),
        lending_type: form.lending_type,
        currency: form.currency.trim().toUpperCase(),
      })
      auth.setActiveWorkspaceId(response.workspace.id)
      await auth.refresh()
      navigate('/app/overview')
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Unable to create the workspace.')
    } finally {
      setBusy(false)
    }
  }

  async function handleJoin(event: FormEvent) {
    event.preventDefault()
    setError(null)
    setBusy(true)
    try {
      await auth.acceptInvitation(codeFromPaste(inviteToken))
      navigate('/app/overview')
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Unable to accept this invitation.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="min-h-[100dvh] bg-[var(--color-canvas)] px-5 py-10 sm:px-8 lg:px-12">
      <div className="mx-auto w-full max-w-6xl">
        <div className="flex flex-wrap items-start justify-between gap-5">
          <div>
            <p className="dash-page-kicker">
              Workspace directory
            </p>
            <h1 className="mt-3 text-3xl font-extrabold tracking-tight text-[var(--color-ink)] sm:text-4xl">
              Choose where you want to work
            </h1>
            <p className="mt-3 max-w-2xl text-sm text-[var(--color-ink-secondary)]">
              Each company workspace keeps its customers, invoices, reminders, members, and
              integrations isolated. Switching workspaces never mixes data.
            </p>
          </div>
          <Button variant="secondary" onClick={() => void auth.logout()} disabled={busy}>
            Sign out
          </Button>
        </div>

        {error && (
          <div
            role="alert"
            className="mt-6 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
          >
            {error}
          </div>
        )}

        <section className="mt-8" aria-labelledby="workspace-list-heading">
          <h2 id="workspace-list-heading" className="text-lg font-bold text-[var(--color-ink)]">
            Your workspaces
          </h2>
          {auth.workspaces.length === 0 ? (
            <Card className="mt-4 p-8 text-center">
              <Buildings size={28} weight="duotone" className="mx-auto text-[var(--color-ink-muted)]" />
              <p className="mt-3 text-sm text-[var(--color-ink-secondary)]">
                You are not a member of any workspace yet. Create one below or accept an invitation.
              </p>
            </Card>
          ) : (
            <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {auth.workspaces.map((workspace) => {
                const active = workspace.id === auth.activeWorkspaceId
                return (
                  <Card key={workspace.id} className="flex flex-col p-5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate text-base font-bold text-[var(--color-ink)]">
                          {workspace.name}
                        </p>
                        <p className="mt-1 font-mono text-xs text-[var(--color-ink-muted)]">
                          {workspace.slug}
                        </p>
                      </div>
                      <span className="status-pill status-neutral">
                        {formatRole(workspace.role)}
                      </span>
                    </div>
                    <p className="mt-4 text-xs text-[var(--color-ink-muted)]">
                      {[workspace.lending_type?.replaceAll('_', ' '), workspace.currency].filter(Boolean).join(' · ')}
                    </p>
                    <div className="mt-5 flex items-center justify-between gap-3">
                      <span
                        className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
                          active ? 'text-[var(--color-primary-ink)]' : 'text-[var(--color-ink-muted)]'
                        }`}
                      >
                        {active ? <ShieldCheck size={14} weight="fill" /> : null}
                        {active ? 'Active' : workspace.onboarding_complete ? 'Ready' : 'Setup pending'}
                      </span>
                      <Button
                        size="sm"
                        trailingIcon={<ArrowRight size={14} weight="bold" />}
                        onClick={() => openWorkspace(workspace.id)}
                      >
                        Open
                      </Button>
                    </div>
                  </Card>
                )
              })}
            </div>
          )}
        </section>

        <div className="mt-10 grid gap-5 lg:grid-cols-2">
          <Card className="p-6">
            <div className="flex items-center gap-2">
              <Plus size={18} weight="bold" className="text-[var(--color-primary)]" />
              <h2 className="text-base font-bold text-[var(--color-ink)]">Create a workspace</h2>
            </div>
            <form className="mt-5 space-y-4" onSubmit={(event) => void handleCreate(event)}>
              {isOwner ? null : (
                <label className="block text-xs font-semibold text-[var(--color-ink-secondary)]">
                  Activation link
                  <input
                    required
                    autoComplete="off"
                    value={activationCode}
                    onChange={(event) => setActivationCode(event.target.value)}
                    className="form-control mt-1.5 font-mono"
                    placeholder="Paste the link you were sent"
                  />
                </label>
              )}
              <label className="block text-xs font-semibold text-[var(--color-ink-secondary)]">
                Company name
                <input
                  required
                  value={form.name}
                  onChange={(event) => setForm((prev) => ({ ...prev, name: event.target.value }))}
                  className="form-control mt-1.5"
                  placeholder="Example Finance Co."
                />
              </label>
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block text-xs font-semibold text-[var(--color-ink-secondary)]">
                  Lending type
                  <select
                    value={form.lending_type}
                    onChange={(event) =>
                      setForm((prev) => ({ ...prev, lending_type: event.target.value }))
                    }
                    className="form-control mt-1.5"
                  >
                    <option value="microfinance">Microfinance</option>
                    <option value="trade_credit">Trade credit</option>
                    <option value="installments">Installments</option>
                    <option value="other">Other</option>
                  </select>
                </label>
                <label className="block text-xs font-semibold text-[var(--color-ink-secondary)]">
                  Currency
                  <input
                    required
                    value={form.currency}
                    onChange={(event) =>
                      setForm((prev) => ({ ...prev, currency: event.target.value }))
                    }
                    className="form-control mt-1.5 font-mono uppercase"
                  />
                </label>
              </div>
              <Button
                type="submit"
                icon={<Plus size={15} weight="bold" />}
                disabled={busy || !form.name.trim()}
                loading={busy}
              >
                Create workspace
              </Button>
            </form>
          </Card>

          <Card className="p-6">
            <div className="flex items-center gap-2">
              <ShieldCheck size={18} weight="bold" className="text-[var(--color-primary)]" />
              <h2 className="text-base font-bold text-[var(--color-ink)]">Accept an invitation</h2>
            </div>
            <p className="mt-3 text-sm text-[var(--color-ink-secondary)]">
              Invitations are issued by a workspace owner or admin and are single-use.
            </p>
            <form className="mt-5 space-y-4" onSubmit={(event) => void handleJoin(event)}>
              <label className="block text-xs font-semibold text-[var(--color-ink-secondary)]">
                Invitation link
                <input
                  required
                  value={inviteToken}
                  onChange={(event) => setInviteToken(event.target.value)}
                  className="form-control mt-1.5 font-mono"
                  placeholder="Paste the link you were sent"
                />
              </label>
              <Button type="submit" variant="secondary" disabled={busy || !inviteToken.trim()}>
                Join workspace
              </Button>
            </form>
          </Card>
        </div>

        <div className="mt-8">
          <Button variant="ghost" onClick={() => navigate('/')}>
            Back to homepage
          </Button>
        </div>
      </div>
    </main>
  )
}
