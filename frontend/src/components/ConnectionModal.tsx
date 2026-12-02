import { CheckCircle, Globe, Key, WarningCircle } from '@phosphor-icons/react'
import { useState } from 'react'
import { ApiError, apiClient, DEFAULT_RENDER_API_URL } from '../lib/api'
import type { ConnectionSettings, HealthResponse } from '../types/api'
import { Button } from './ui/Button'
import { Modal } from './ui/Modal'

interface ConnectionModalProps {
  open: boolean
  settings: ConnectionSettings
  onClose: () => void
  onSave: (next: ConnectionSettings) => void
}

function ConnectionForm({
  settings,
  onClose,
  onSave,
}: Omit<ConnectionModalProps, 'open'>) {
  const [baseUrl, setBaseUrl] = useState(settings.baseUrl)
  const [apiKey, setApiKey] = useState(settings.apiKey)
  const [testing, setTesting] = useState(false)
  const [probeResult, setProbeResult] = useState<{
    ok: boolean
    message: string
    health?: HealthResponse
  } | null>(null)

  async function handleTestConnection() {
    setTesting(true)
    setProbeResult(null)
    const candidate: ConnectionSettings = {
      baseUrl: baseUrl.trim() || DEFAULT_RENDER_API_URL,
      apiKey: apiKey.trim(),
    }
    try {
      const health = await apiClient.getHealth(candidate)
      await apiClient.getSummaryReport(candidate)
      setProbeResult({
        ok: true,
        message: `Connected cleanly (${health.llm_provider || 'llm'} · ${health.llm_model || 'default'} · DB ${health.database}).`,
        health,
      })
    } catch (err) {
      const message =
        err instanceof ApiError
          ? `${err.status === 401 ? 'Authentication error (401): check X-API-Key. ' : ''}${err.detail}`
          : 'Connection test failed.'
      setProbeResult({ ok: false, message })
    } finally {
      setTesting(false)
    }
  }

  return (
    <div className="space-y-5">
      <div className="space-y-2">
        <label
          htmlFor="conn-base-url"
          className="flex items-center gap-1.5 text-xs font-semibold text-[var(--color-ink)]"
        >
          <Globe size={15} />
          <span>API Base URL</span>
        </label>
        <input
          id="conn-base-url"
          type="text"
          value={baseUrl}
          onChange={(event) => setBaseUrl(event.target.value)}
          placeholder={DEFAULT_RENDER_API_URL}
          className="w-full h-10 px-3 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] text-sm font-mono text-[var(--color-ink)] focus:outline-none focus:border-[var(--color-primary)]"
        />
        <div className="flex flex-wrap gap-2 pt-0.5">
          {import.meta.env.DEV && (
            <button
              type="button"
              onClick={() => setBaseUrl('/api')}
              className="text-[11px] font-mono px-2.5 py-1 rounded-md bg-[var(--color-surface-subtle)] hover:bg-[var(--color-surface-hover)] text-[var(--color-ink-secondary)]"
            >
              Use Dev Proxy (/api)
            </button>
          )}
          <button
            type="button"
            onClick={() => setBaseUrl(DEFAULT_RENDER_API_URL)}
            className="text-[11px] font-mono px-2.5 py-1 rounded-md bg-[var(--color-surface-subtle)] hover:bg-[var(--color-surface-hover)] text-[var(--color-ink-secondary)]"
          >
            Use Render Production URL
          </button>
        </div>
      </div>

      <div className="space-y-2">
        <label
          htmlFor="conn-api-key"
          className="flex items-center gap-1.5 text-xs font-semibold text-[var(--color-ink)]"
        >
          <Key size={15} />
          <span>X-API-Key (APP_API_KEY)</span>
        </label>
        <input
          id="conn-api-key"
          type="password"
          value={apiKey}
          onChange={(event) => setApiKey(event.target.value)}
          placeholder="Paste APP_API_KEY if enabled on Render"
          autoComplete="off"
          className="w-full h-10 px-3 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] text-sm font-mono text-[var(--color-ink)] focus:outline-none focus:border-[var(--color-primary)]"
        />
        <p className="text-xs text-[var(--color-ink-muted)]">
          Stored only in your browser session storage (sessionStorage) for sending X-API-Key headers.
        </p>
      </div>

      {probeResult && (
        <div
          className={[
            'flex items-start gap-2.5 p-3.5 rounded-xl border text-xs',
            probeResult.ok
              ? 'bg-[var(--color-primary-soft)] border-emerald-200 text-[var(--color-primary-ink)]'
              : 'bg-[var(--color-danger-soft)] border-[var(--color-danger-border)] text-[var(--color-danger-ink)]',
          ].join(' ')}
        >
          {probeResult.ok ? (
            <CheckCircle size={17} weight="fill" className="shrink-0 mt-0.5" />
          ) : (
            <WarningCircle size={17} weight="fill" className="shrink-0 mt-0.5" />
          )}
          <span>{probeResult.message}</span>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[var(--color-border)]">
        <Button
          variant="secondary"
          size="md"
          loading={testing}
          onClick={handleTestConnection}
        >
          Test /health & Auth
        </Button>
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="md" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="primary"
            size="md"
            onClick={() => {
              onSave({ baseUrl, apiKey })
              onClose()
            }}
          >
            Save Settings
          </Button>
        </div>
      </div>
    </div>
  )
}

export function ConnectionModal({
  open,
  settings,
  onClose,
  onSave,
}: ConnectionModalProps) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Backend Connection & API Key"
      subtitle="Connect this console to your Render FastAPI deployment or Vite dev proxy."
    >
      {open && (
        <ConnectionForm
          key={`${settings.baseUrl}-${settings.apiKey}`}
          settings={settings}
          onClose={onClose}
          onSave={onSave}
        />
      )}
    </Modal>
  )
}
