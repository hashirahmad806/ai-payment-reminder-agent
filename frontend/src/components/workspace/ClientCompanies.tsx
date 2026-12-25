import { useCallback, useState, type FormEvent } from 'react'
import { SUBSCRIPTION_STATE, subscriptionNote } from '../../lib/subscription'
import { errorText, useAsyncData } from '../../lib/useAsyncData'
import { workspaceApi } from '../../lib/workspaceApi'
import { useAuth } from '../../state/AuthContext'
import type { ClientCompany } from '../../types/workspace'
import { Button } from '../ui/Button'
import { Card } from '../ui/Card'
import { WorkspaceErrorState, WorkspaceSkeletonRows } from './WorkspaceStates'

export function ClientCompanies() {
  const { config } = useAuth()
  const load = useCallback(() => workspaceApi.listClients(config), [config])
  const { data, error, reload } = useAsyncData(load, 'Unable to load client companies.')

  return (
    <Card className="ws-overview-panel mt-4">
      <h2 className="ws-section-title">Client companies and payments</h2>
      <p className="ws-section-sub">
        Clients pay you outside PayPulse. Record each payment here. Sending and changes stop 7 days after the paid date;
        nothing is deleted.
      </p>
      {error && !data ? (
        <WorkspaceErrorState message={error} onRetry={reload} />
      ) : !data ? (
        <WorkspaceSkeletonRows />
      ) : data.clients.length === 0 ? (
        <p className="ws-section-sub mt-2">No client companies yet.</p>
      ) : (
        <ul className="mt-2">
          {data.clients.map((client) => (
            <ClientRow key={`${client.id}-${client.monthly_fee}-${client.paid_until}`} client={client} onChange={reload} />
          ))}
        </ul>
      )}
    </Card>
  )
}

function ClientRow({ client, onChange }: { client: ClientCompany; onChange: () => void }) {
  const { config } = useAuth()
  const [fee, setFee] = useState(client.monthly_fee?.toString() ?? '')
  const [until, setUntil] = useState(client.paid_until ?? '')
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function run(name: string, action: () => Promise<unknown>) {
    setBusy(name)
    setError(null)
    try {
      await action()
      onChange()
    } catch (caught) {
      setError(errorText(caught, 'The change could not be saved.'))
    } finally {
      setBusy(null)
    }
  }

  function save(event: FormEvent) {
    event.preventDefault()
    void run('save', () =>
      workspaceApi.updateClient(config, client.id, { monthly_fee: fee === '' ? null : Number(fee), paid_until: until || null }),
    )
  }

  const paused = client.state === 'paused'

  return (
    <li className="border-t border-[var(--color-border)] py-3 first:border-t-0">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="min-w-0">
          <strong className="block truncate text-sm">{client.name}</strong>
          <span className="block text-xs text-[var(--color-ink-muted)]">
            {client.owner_email} · {client.people} in team · {client.borrowers} borrowers
          </span>
        </span>
        <span className="status-pill status-neutral">
          <span className={`h-1.5 w-1.5 rounded-full ${SUBSCRIPTION_STATE[client.state].dot}`} />
          {SUBSCRIPTION_STATE[client.state].label}
        </span>
      </div>
      <p className="mt-1 text-xs text-[var(--color-ink-muted)]">{subscriptionNote(client)}</p>
      {error ? <p role="alert" className="ws-inline-error mt-2">{error}</p> : null}
      <form className="mt-2 flex flex-wrap items-end gap-2" onSubmit={save}>
        <label className="grid gap-1 text-xs font-semibold">
          Monthly fee
          <input type="number" min="0" step="any" className="form-control w-32 font-mono" value={fee} onChange={(event) => setFee(event.target.value)} />
        </label>
        <label className="grid gap-1 text-xs font-semibold">
          Paid until
          <input type="date" className="form-control font-mono" value={until} onChange={(event) => setUntil(event.target.value)} />
        </label>
        <Button size="sm" type="submit" variant="secondary" loading={busy === 'save'}>Save</Button>
        <Button size="sm" loading={busy === 'pay'} onClick={() => void run('pay', () => workspaceApi.recordPayment(config, client.id))}>
          Record 1 month paid
        </Button>
        <Button
          size="sm"
          variant="ghost"
          loading={busy === 'pause'}
          onClick={() => void run('pause', () => workspaceApi.updateClient(config, client.id, { paused: !paused }))}
        >
          {paused ? 'Resume' : 'Pause access'}
        </Button>
      </form>
    </li>
  )
}
