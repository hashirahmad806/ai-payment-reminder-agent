import { useState } from 'react'
import { errorText } from '../../lib/useAsyncData'
import { workspaceApi } from '../../lib/workspaceApi'
import { useAuth } from '../../state/AuthContext'
import type { AutoReminderSetting } from '../../types/workspace'
import { Button } from '../ui/Button'
import { Card } from '../ui/Card'

interface Props {
  workspaceId: string
  saved: AutoReminderSetting
  canChange: boolean
}

/** The one switch that lets messages go out without anyone reading them first. */
export function AutoRemindersCard({ workspaceId, saved, canChange }: Props) {
  const { config } = useAuth()
  const [current, setCurrent] = useState(saved)
  const [days, setDays] = useState(saved.days_before)
  const [agreed, setAgreed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState<string | null>(null)

  async function save(next: AutoReminderSetting, message: string) {
    setBusy(true)
    setError(null)
    setDone(null)
    try {
      await workspaceApi.updateWorkspace(config, workspaceId, { settings: { auto_reminders: next } })
      setCurrent(next)
      setAgreed(false)
      setDone(message)
    } catch (caught) {
      setError(errorText(caught, 'The setting could not be saved.'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card className="ws-overview-panel">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="ws-section-title">Automatic reminders</h2>
        <span className={`status-pill ${current.enabled ? 'status-success' : 'status-neutral'}`}>
          {current.enabled ? 'On' : 'Off'}
        </span>
      </div>
      <p className="ws-section-sub mt-2">
        Sends one WhatsApp message shortly before a loan is due, between 9:00 and 20:00, without anyone approving it.
        Overdue loans still wait for you.
      </p>

      {error ? <p role="alert" className="ws-inline-error mt-3">{error}</p> : null}
      {done ? <p role="status" className="ws-inline-success mt-3">{done}</p> : null}

      {canChange ? (
        <div className="mt-4 grid gap-3">
          <label className="ws-field">
            <span>Send this long before the due date</span>
            <select className="form-control" value={days} onChange={(event) => setDays(Number(event.target.value))}>
              <option value={1}>1 day before</option>
              <option value={2}>2 days before</option>
              <option value={3}>3 days before</option>
            </select>
          </label>
          {current.enabled ? (
            <div className="flex flex-wrap gap-2">
              <Button
                loading={busy}
                disabled={days === current.days_before}
                onClick={() => void save({ enabled: true, days_before: days }, 'Saved.')}
              >
                Save
              </Button>
              <Button
                variant="secondary"
                disabled={busy}
                onClick={() => void save({ enabled: false, days_before: days }, 'Automatic reminders are off.')}
              >
                Turn off
              </Button>
            </div>
          ) : (
            <>
              <label className="ws-confirm">
                <input type="checkbox" checked={agreed} onChange={(event) => setAgreed(event.target.checked)} />
                <span>I understand messages will reach borrowers without anyone checking them first.</span>
              </label>
              <div>
                <Button
                  loading={busy}
                  disabled={!agreed}
                  onClick={() => void save({ enabled: true, days_before: days }, 'Automatic reminders are on.')}
                >
                  Turn on
                </Button>
              </div>
            </>
          )}
        </div>
      ) : (
        <p className="mt-3 text-sm text-[var(--color-ink-muted)]">Only an owner or admin can change this.</p>
      )}
    </Card>
  )
}
