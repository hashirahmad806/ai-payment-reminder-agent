import { Copy } from '@phosphor-icons/react'
import { useState, type FormEvent, type ReactNode } from 'react'
import { errorText } from '../../lib/useAsyncData'
import { workspaceApi } from '../../lib/workspaceApi'
import { useAuth } from '../../state/AuthContext'
import type { CompanyConnections } from '../../types/workspace'
import { Button } from '../ui/Button'
import { Card } from '../ui/Card'

interface Props {
  workspaceId: string
  connections: CompanyConnections
  onChange: (next: CompanyConnections) => void
}

/** Keys are typed here, sent once and never shown again. */
function SecretField({ label, name, help, secret = true, required = true, placeholder }: {
  label: string
  name: string
  help?: string
  secret?: boolean
  required?: boolean
  placeholder?: string
}) {
  return (
    <label className="ws-field">
      <span>{label}</span>
      <input
        className="form-control"
        name={name}
        type={secret ? 'password' : 'text'}
        autoComplete={secret ? 'new-password' : 'off'}
        spellCheck={false}
        required={required}
        placeholder={placeholder}
      />
      {help ? <small>{help}</small> : null}
    </label>
  )
}

function useConnectionActions({ workspaceId, onChange }: Props, kind: 'ai' | 'whatsapp') {
  const { config } = useAuth()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState<string | null>(null)
  const [editing, setEditing] = useState(false)
  const [removing, setRemoving] = useState(false)

  async function run(action: () => Promise<CompanyConnections>, message: string) {
    setBusy(true)
    setError(null)
    setDone(null)
    try {
      onChange(await action())
      setDone(message)
      setEditing(false)
      setRemoving(false)
    } catch (caught) {
      setError(errorText(caught, 'That did not work. Please try again.'))
    } finally {
      setBusy(false)
    }
  }

  const remove = () => run(() => workspaceApi.removeConnection(config, workspaceId, kind), 'Removed.')
  return { config, busy, error, done, editing, setEditing, removing, setRemoving, run, remove }
}

type Actions = ReturnType<typeof useConnectionActions>

function ConnectionCard({ title, summary, note, connections, connected, actions, footer, children }: {
  title: string
  summary: ReactNode
  note: string
  connections: CompanyConnections
  connected: boolean
  actions: Actions
  footer?: ReactNode
  children: ReactNode
}) {
  const open = actions.editing || !connected
  return (
    <Card className="ws-overview-panel">
      <h2 className="ws-section-title">{title}</h2>
      <p className="ws-section-sub">{note}</p>
      <div className="mt-3 text-sm">{summary}</div>
      {actions.error ? <p role="alert" className="ws-inline-error mt-3">{actions.error}</p> : null}
      {actions.done ? <p role="status" className="ws-inline-success mt-3">{actions.done}</p> : null}
      {!connections.can_change ? (
        <p className="mt-3 text-sm text-[var(--color-ink-muted)]">An owner or admin of this company can change this.</p>
      ) : !connections.can_store_keys ? (
        <p className="ws-inline-warn mt-3">
          Saving keys is not switched on yet. Whoever runs this website needs to set SETTINGS_ENCRYPTION_KEY on the server.
        </p>
      ) : (
        <>
          {connected ? (
            <div className="mt-3 flex flex-wrap gap-2">
              <Button size="sm" variant="secondary" onClick={() => actions.setEditing(!actions.editing)}>
                {actions.editing ? 'Cancel' : 'Change'}
              </Button>
              {actions.removing ? (
                <>
                  <Button size="sm" variant="danger" loading={actions.busy} onClick={() => void actions.remove()}>
                    Yes, remove it
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => actions.setRemoving(false)}>Keep it</Button>
                </>
              ) : (
                <Button size="sm" variant="ghost" onClick={() => actions.setRemoving(true)}>Remove</Button>
              )}
            </div>
          ) : null}
          {open ? children : null}
        </>
      )}
      {footer}
    </Card>
  )
}

export function AiConnection(props: Props) {
  const { connections, workspaceId } = props
  const actions = useConnectionActions(props, 'ai')
  const own = connections.ai.own
  const [provider, setProvider] = useState(own?.provider ?? connections.ai_providers[0]?.key ?? '')
  const chosen = connections.ai_providers.find((item) => item.key === provider)

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    void actions.run(
      () => workspaceApi.saveAiConnection(actions.config, workspaceId, {
        provider,
        api_key: String(form.get('api_key') ?? '').trim(),
        model: String(form.get('model') ?? '').trim(),
      }),
      'Your key works and was saved.',
    )
  }

  return (
    <ConnectionCard
      title="AI model"
      note="Used by the agent and for reading photos of borrower lists."
      connections={connections}
      connected={Boolean(own)}
      actions={actions}
      summary={
        own ? (
          <p>
            <strong>{own.label}</strong> with <span className="ws-mono">{own.model}</span>
            {own.hint ? <>, key ending <span className="ws-mono">{own.hint}</span></> : null}
          </p>
        ) : (
          <p>{connections.ai.built_in ? "Using the website's built-in AI. Add your own key to use your own account." : 'No AI is connected yet. Add your key to use the agent.'}</p>
        )
      }
    >
      <form className="mt-4 grid gap-3" onSubmit={submit}>
        <label className="ws-field">
          <span>Provider</span>
          <select className="form-control" value={provider} onChange={(event) => setProvider(event.target.value)}>
            {connections.ai_providers.map((item) => <option key={item.key} value={item.key}>{item.label}</option>)}
          </select>
        </label>
        <SecretField label="API key" name="api_key" help="Create it in your provider's console. The provider bills your own account." />
        <SecretField key={provider} label="Model" name="model" secret={false} required={false} placeholder={chosen?.model} help="Leave empty to use the model shown." />
        <Button type="submit" loading={actions.busy}>Check and save key</Button>
      </form>
    </ConnectionCard>
  )
}

export function WhatsAppConnection(props: Props) {
  const { connections, workspaceId } = props
  const actions = useConnectionActions(props, 'whatsapp')
  const { own, webhook, built_in } = connections.whatsapp
  const [provider, setProvider] = useState(own?.provider ?? 'green_api')

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const fields: Record<string, string> = {}
    new FormData(event.currentTarget).forEach((value, key) => {
      fields[key] = String(value).trim()
    })
    void actions.run(
      () => workspaceApi.saveWhatsAppConnection(actions.config, workspaceId, { provider, fields }),
      'Your WhatsApp account was checked and saved.',
    )
  }

  return (
    <ConnectionCard
      title="WhatsApp number"
      note="Reminders and surveys go out from this number, and replies come back to your company only."
      connections={connections}
      connected={Boolean(own)}
      actions={actions}
      footer={webhook ? <Webhook webhook={webhook} meta={own?.provider === 'meta'} /> : null}
      summary={
        own ? (
          <p><strong>{own.label}</strong>{own.hint ? <>, <span className="ws-mono">{own.hint}</span></> : null}</p>
        ) : (
          <p>{built_in ? "Using the server's own number. Add an account here to use a different one." : 'No number is connected. You can do test runs, but nothing is sent.'}</p>
        )
      }
    >
      <form className="mt-4 grid gap-3" onSubmit={submit}>
        <label className="ws-field">
          <span>Service</span>
          <select className="form-control" value={provider} onChange={(event) => setProvider(event.target.value)}>
            <option value="green_api">Green-API (link a phone by QR code)</option>
            <option value="meta">Meta WhatsApp Cloud API (official)</option>
          </select>
        </label>
        {provider === 'green_api' ? (
          <div key="green" className="grid gap-3">
            <SecretField label="idInstance" name="id_instance" secret={false} />
            <SecretField label="apiTokenInstance" name="api_token" />
            <SecretField label="apiUrl" name="api_url" secret={false} required={false} placeholder="https://7103.api.greenapi.com" help="Copy all three from your Green-API console." />
          </div>
        ) : (
          <div key="meta" className="grid gap-3">
            <SecretField label="Phone number ID" name="phone_number_id" secret={false} />
            <SecretField label="Access token" name="access_token" help="Use a permanent token; a temporary one stops after a day." />
            <SecretField label="App secret" name="app_secret" />
            <SecretField label="Reminder template name" name="reminder_template" secret={false} required={false} />
            <SecretField label="Survey template name" name="survey_template" secret={false} required={false} />
            <SecretField label="Template language" name="template_language" secret={false} required={false} placeholder="en_US" />
          </div>
        )}
        <Button type="submit" loading={actions.busy}>Check and save account</Button>
      </form>
    </ConnectionCard>
  )
}

function Webhook({ webhook, meta }: { webhook: { url: string; token: string }; meta: boolean }) {
  const [copied, setCopied] = useState('')

  async function copy(name: string, value: string) {
    try {
      await navigator.clipboard.writeText(value)
      setCopied(name)
    } catch {
      setCopied('')
    }
  }

  const rows = [
    { name: 'Webhook address', value: webhook.url },
    { name: meta ? 'Verify token' : 'Webhook token', value: webhook.token },
  ]
  return (
    <div className="mt-5 grid gap-3 border-t border-[var(--color-border)] pt-4">
      <h3 className="text-sm font-bold">One last step: receive replies</h3>
      <p className="text-sm text-[var(--color-ink-muted)]">
        {meta
          ? 'In your Meta app, open WhatsApp, then Configuration. Enter these two values and subscribe to “messages”.'
          : 'In your Green-API console, open the instance settings. Enter these two values and switch on incoming and outgoing message webhooks.'}
      </p>
      {rows.map((row) => (
        <div key={row.name}>
          <p className="text-xs font-semibold">{row.name}</p>
          <code className="mt-1 block break-all font-mono text-xs">{row.value}</code>
          <Button size="sm" variant="secondary" className="mt-2" icon={<Copy size={14} weight="bold" />} onClick={() => void copy(row.name, row.value)}>
            {copied === row.name ? 'Copied' : `Copy ${row.name.toLowerCase()}`}
          </Button>
        </div>
      ))}
    </div>
  )
}
