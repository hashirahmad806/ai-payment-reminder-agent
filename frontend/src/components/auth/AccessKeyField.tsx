import { useEffect, useState, type FormEvent } from 'react'
import { workspaceApi } from '../../lib/workspaceApi'
import { useAuth } from '../../state/AuthContext'
import { Button } from '../ui/Button'

/** Shown only when the deployment is protected by a shared access key. */
export function AccessKeyField() {
  const { config, setAccessKey } = useAuth()
  const [required, setRequired] = useState(false)
  const [draft, setDraft] = useState('')

  useEffect(() => {
    let active = true
    workspaceApi
      .requiresAccessKey(config)
      .then((value) => active && setRequired(value))
      .catch(() => undefined)
    return () => {
      active = false
    }
  }, [config])

  if (!required) return null

  function save(event: FormEvent) {
    event.preventDefault()
    setAccessKey(draft)
    setDraft('')
  }

  return (
    <form
      onSubmit={save}
      className="mt-5 rounded-xl border border-[var(--color-border)] bg-[var(--color-canvas)] p-3.5"
    >
      <label htmlFor="access-key" className="text-xs font-semibold text-[var(--color-ink)]">
        Server access key
      </label>
      <p className="mt-1 text-xs text-[var(--color-ink-muted)]">
        {config.apiKey
          ? 'A key is saved for this browser tab. Enter a new one to replace it.'
          : 'This PayPulse server needs its access key before you can sign in. Ask your administrator.'}
      </p>
      <div className="mt-2 flex gap-2">
        <input
          id="access-key"
          type="password"
          autoComplete="off"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          className="h-9.5 min-w-0 flex-1 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 font-mono text-sm focus:border-[var(--color-primary)] focus:outline-none focus:ring-4 focus:ring-emerald-500/10"
        />
        <Button type="submit" variant="secondary" disabled={!draft.trim()}>
          Save key
        </Button>
      </div>
    </form>
  )
}
