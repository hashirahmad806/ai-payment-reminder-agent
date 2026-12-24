import { useState, type FormEvent } from 'react'
import { EMPTY_ROW } from '../../lib/importRows'
import { errorText } from '../../lib/useAsyncData'
import { workspaceApi } from '../../lib/workspaceApi'
import { useAuth } from '../../state/AuthContext'
import type { ImportedRow, ImportValues, WorkspaceSummary } from '../../types/workspace'
import { Button } from '../ui/Button'
import { Modal } from '../ui/Modal'

/** One form for a new borrower and what they owe, checked the same way as an imported list. */
export function AddBorrowerDialog({ workspace, onClose, onSaved }: { workspace: WorkspaceSummary; onClose: () => void; onSaved: () => void }) {
  const { config } = useAuth()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [problems, setProblems] = useState<ImportedRow['problems']>({})

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const row: ImportValues = { ...EMPTY_ROW }
    for (const [name, value] of form) row[name as keyof ImportValues] = String(value).trim()
    setBusy(true)
    setError(null)
    setProblems({})
    try {
      const result = await workspaceApi.saveImport(config, workspace.id, [row], 'form')
      if (result.saved) return onSaved()
      setProblems(result.rows[0]?.problems ?? {})
      setError('Check the marked details.')
    } catch (caught) {
      setError(errorText(caught, 'The borrower could not be added.'))
    }
    setBusy(false)
  }

  const field = (name: keyof ImportValues, label: string, input: React.InputHTMLAttributes<HTMLInputElement>, hint?: string) => (
    <label className="ws-field">
      <span>{label}</span>
      <input
        name={name}
        autoComplete="off"
        className="form-control"
        aria-invalid={problems[name] ? true : undefined}
        aria-describedby={problems[name] || hint ? `add-${name}-note` : undefined}
        {...input}
      />
      {problems[name] ? (
        <small id={`add-${name}-note`} className="ws-field-error">{problems[name]}</small>
      ) : hint ? (
        <small id={`add-${name}-note`}>{hint}</small>
      ) : null}
    </label>
  )

  return (
    <Modal open title="Add borrower" subtitle="With the loan, so reminders can be prepared" onClose={onClose}>
      <form className="ws-form-grid" onSubmit={(event) => void submit(event)}>
        {error ? <p role="alert" className="ws-inline-error is-wide">{error}</p> : null}
        <div className="is-wide">{field('full_name', 'Full name', { required: true, autoFocus: true })}</div>
        <div className="is-wide">
          {field('phone', 'WhatsApp number', { required: true, type: 'tel', inputMode: 'tel' },
            workspace.currency === 'PKR' ? 'For example 0300 1234567.' : 'With the country code, for example +1 202 555 0143.')}
        </div>
        {field('amount', `Amount (${workspace.currency})`, { inputMode: 'decimal' })}
        {field('due_date', 'Return date', { type: 'date' })}
        {field('email', 'Email (optional)', { type: 'email' })}
        {field('invoice_number', 'Invoice number (optional)', {}, 'Made for you if left empty.')}
        <p className="ws-form-note is-wide">Leave amount and date empty to add only the borrower.</p>
        <Button type="submit" size="lg" loading={busy} className="is-wide">Add borrower</Button>
      </form>
    </Modal>
  )
}
