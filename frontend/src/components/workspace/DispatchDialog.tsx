import { Flask, PaperPlaneTilt, WarningCircle } from '@phosphor-icons/react'
import { useState } from 'react'
import { errorText } from '../../lib/useAsyncData'
import type { DispatchTotals } from '../../types/workspace'
import { Button } from '../ui/Button'
import { Modal } from '../ui/Modal'

interface DispatchDialogProps {
  /** Exactly the approved messages this dialog will send. */
  items: { id: number; name: string; phone: string }[]
  /** Sends or tests one item. */
  send: (id: number, dryRun: boolean) => Promise<DispatchTotals>
  /** What happens after WhatsApp accepts a message. */
  sentHint: string
  single: boolean
  onClose: () => void
  onSent: () => void
}

export function DispatchDialog({ items, send, sentHint, single, onClose, onSent }: DispatchDialogProps) {
  const [liveConfirmed, setLiveConfirmed] = useState(false)
  const [busy, setBusy] = useState<'test' | 'live' | null>(null)
  const [summary, setSummary] = useState<DispatchTotals | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [progress, setProgress] = useState(0)
  const count = items.length
  const noun = count === 1 ? 'message' : 'messages'
  const liveDone = summary !== null && !summary.dry_run

  async function dispatch(dryRun: boolean) {
    setBusy(dryRun ? 'test' : 'live')
    setError(null)
    setProgress(0)
    const total: DispatchTotals = { dry_run: dryRun, total: 0, sent: 0, failed: 0, errors: [] }
    try {
      // One request per listed item, so nothing approved elsewhere is swept in.
      for (const item of items) {
        const result = await send(item.id, dryRun)
        total.total += result.total
        total.sent += result.sent
        total.failed += result.failed
        total.errors.push(...result.errors)
        setProgress((done) => done + 1)
      }
      setSummary(total)
    } catch (caught) {
      const reason = errorText(caught, 'The messages could not be sent.')
      setError(
        dryRun || total.total === 0
          ? reason
          : `Stopped after ${total.total} of ${count}. ${total.sent} accepted, ${total.failed} failed. ${reason}`,
      )
    } finally {
      if (!dryRun) onSent()
      setBusy(null)
      setLiveConfirmed(false)
    }
  }

  return (
    <Modal
      open
      title={single ? `Send to ${items[0].name}` : `Send ${count} approved ${noun}`}
      subtitle="Start with a test run. It checks every recipient and sends nothing."
      onClose={() => {
        // Keep the outcome of a live send on screen.
        if (busy !== 'live') onClose()
      }}
    >
      <ul className="ws-dispatch-list">
        {items.map((item) => (
          <li key={item.id}>
            <span>{item.name}</span>
            <span className="ws-mono">{item.phone}</span>
          </li>
        ))}
      </ul>

      {error ? <p role="alert" className="ws-inline-error mt-4">{error}</p> : null}

      {summary ? (
        <div
          role="status"
          className={`mt-4 animate-fade-slide-up ${summary.failed > 0 ? 'ws-inline-warn' : 'ws-inline-success'}`}
        >
          <strong>
            {summary.dry_run
              ? `Test run finished. ${summary.sent} ready, ${summary.failed} with problems. Nothing was sent.`
              : `${summary.sent} accepted by WhatsApp, ${summary.failed} failed.`}
          </strong>
          {!summary.dry_run && summary.sent > 0 ? (
            <p className="mt-1">{sentHint}</p>
          ) : null}
          {summary.errors.length > 0 ? (
            <ul className="mt-2 list-disc pl-4">
              {summary.errors.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}

      {liveDone ? (
        <div className="mt-5 flex justify-end">
          <Button onClick={onClose}>Done</Button>
        </div>
      ) : (
        <>
          <Button
            className="mt-5 w-full"
            size="lg"
            icon={<Flask size={17} weight="bold" />}
            loading={busy === 'test'}
            disabled={busy !== null}
            onClick={() => void dispatch(true)}
          >
            {busy === 'test' && count > 1
              ? `Testing ${progress} of ${count}`
              : summary
                ? 'Run test again'
                : 'Test run (sends nothing)'}
          </Button>

          <section className="ws-live-zone" aria-label="Live sending">
            <p className="flex items-center gap-2 text-sm font-semibold">
              <WarningCircle size={17} weight="fill" /> Live sending
            </p>
            <label className="mt-2 flex items-start gap-2.5 text-sm">
              <input
                type="checkbox"
                className="mt-1"
                checked={liveConfirmed}
                onChange={(event) => setLiveConfirmed(event.target.checked)}
              />
              <span>
                Send {count} real WhatsApp {noun} now. This cannot be undone.
              </span>
            </label>
            <Button
              className="mt-3"
              variant="danger"
              icon={<PaperPlaneTilt size={16} weight="bold" />}
              loading={busy === 'live'}
              disabled={!liveConfirmed || busy !== null}
              onClick={() => void dispatch(false)}
            >
              {busy === 'live' && count > 1 ? `Sending ${progress} of ${count}` : 'Send live'}
            </Button>
          </section>
        </>
      )}
    </Modal>
  )
}
