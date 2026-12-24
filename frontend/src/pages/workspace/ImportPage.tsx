import { ArrowLeft, Camera, CheckCircle, DownloadSimple, FileXls, Keyboard, PencilSimple, Trash } from '@phosphor-icons/react'
import { useEffect, useRef, useState, type DragEvent } from 'react'
import { Link } from 'react-router-dom'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { AddBorrowerDialog } from '../../components/workspace/AddBorrowerDialog'
import { PageHeader, WorkspaceEmptyState } from '../../components/workspace/WorkspaceStates'
import { formatWorkspaceDate, formatWorkspaceMoney } from '../../lib/formatWorkspace'
import { isPhoto, shrinkPhoto, toValues } from '../../lib/importRows'
import { errorText } from '../../lib/useAsyncData'
import { workspaceApi } from '../../lib/workspaceApi'
import { useAuth } from '../../state/AuthContext'
import type { ImportedRow, ImportSaveResult, ImportValues, WorkspaceSummary } from '../../types/workspace'

export function ImportPage() {
  const { activeWorkspace, can } = useAuth()
  if (!activeWorkspace) return null
  if (!can('write')) {
    return (
      <>
        <PageHeader eyebrow="Borrowers and loans" title="Import borrowers" />
        <Card>
          <WorkspaceEmptyState
            icon={<FileXls size={22} weight="duotone" />}
            title="You have read-only access"
            description="Ask an operator or the owner of this workspace to add borrowers."
          />
        </Card>
      </>
    )
  }
  return <ImportView key={activeWorkspace.id} workspace={activeWorkspace} />
}

type Row = ImportedRow & { key: number; editing: boolean }

interface Review {
  source: 'file' | 'photo'
  name: string
  notes: string[]
  photoUrl: string | null
}

const COLUMNS: { field: keyof ImportValues; label: string }[] = [
  { field: 'full_name', label: 'Name' },
  { field: 'phone', label: 'WhatsApp number' },
  { field: 'amount', label: 'Amount' },
  { field: 'due_date', label: 'Return date' },
  { field: 'email', label: 'Email' },
  { field: 'invoice_number', label: 'Invoice' },
  { field: 'status', label: 'Paid?' },
]

const hasProblems = (row: ImportedRow) => Object.keys(row.problems).length > 0
const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`

function ImportView({ workspace }: { workspace: WorkspaceSummary }) {
  const { config } = useAuth()
  const [review, setReview] = useState<Review | null>(null)
  const [rows, setRows] = useState<Row[]>([])
  const [done, setDone] = useState<ImportSaveResult | null>(null)
  const [busy, setBusy] = useState<'reading' | 'saving' | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [confirmed, setConfirmed] = useState(false)
  const [dirty, setDirty] = useState(false)
  const [typing, setTyping] = useState(false)
  const [added, setAdded] = useState(false)
  const latestCheck = useRef(0)
  const heading = useRef<HTMLHeadingElement>(null)
  const step = done ? 3 : review ? 2 : 1
  const shownStep = useRef(step)

  useEffect(() => {
    if (shownStep.current !== step) heading.current?.focus()
    shownStep.current = step
  }, [step])

  const photoUrl = review?.photoUrl
  useEffect(() => () => { if (photoUrl) URL.revokeObjectURL(photoUrl) }, [photoUrl])

  async function open(file: File | undefined) {
    if (!file || busy) return
    setBusy('reading')
    setError(null)
    setAdded(false)
    try {
      const photo = isPhoto(file)
      const result = await workspaceApi.readImport(config, workspace.id, photo ? await shrinkPhoto(file) : file)
      setRows(result.rows.map((row, key) => ({ ...row, key, editing: hasProblems(row) })))
      setReview({
        source: result.source,
        name: file.name,
        notes: result.notes,
        photoUrl: photo && URL.createObjectURL ? URL.createObjectURL(file) : null,
      })
      setConfirmed(false)
      setDirty(false)
    } catch (caught) {
      setError(errorText(caught, 'That file could not be read.'))
    } finally {
      setBusy(null)
    }
  }

  function startAgain() {
    latestCheck.current += 1
    setReview(null)
    setRows([])
    setDone(null)
    setError(null)
    setDirty(false)
  }

  /** Puts the server's verdict on each row, leaving alone anything typed since it was asked. */
  function applyChecked(sent: Row[], checked: ImportedRow[]) {
    setRows((current) =>
      current.map((row) => {
        const at = sent.findIndex((item) => item.key === row.key)
        const result = checked[at]
        if (!result) return row
        const unchanged = COLUMNS.every(({ field }) => row[field] === sent[at][field])
        if (!unchanged) return row
        return { ...row, ...result, editing: row.editing || hasProblems(result) }
      }),
    )
  }

  async function check(list: Row[]) {
    if (list.length === 0) return
    const request = ++latestCheck.current
    try {
      const result = await workspaceApi.checkImport(config, workspace.id, list.map(toValues))
      if (request !== latestCheck.current) return
      applyChecked(list, result.rows)
      setDirty(false)
      setError(null)
    } catch (caught) {
      if (request === latestCheck.current) setError(errorText(caught, 'The rows could not be checked.'))
    }
  }

  function change(key: number, field: keyof ImportValues, value: string) {
    setRows((current) => current.map((row) => (row.key === key ? { ...row, [field]: value } : row)))
    setDirty(true)
    setConfirmed(false)
  }

  function remove(keys: number[]) {
    const left = rows.filter((row) => !keys.includes(row.key))
    setRows(left)
    setConfirmed(false)
    void check(left)
  }

  async function save() {
    if (!review) return
    const sent = rows
    latestCheck.current += 1
    setBusy('saving')
    setError(null)
    try {
      const result = await workspaceApi.saveImport(config, workspace.id, sent.map(toValues), review.source)
      if (result.saved) {
        setDone(result)
      } else {
        applyChecked(sent, result.rows)
        setConfirmed(false)
        setDirty(false)
        setError('Nothing was added yet. Check the marked rows.')
      }
    } catch (caught) {
      setError(errorText(caught, 'The list could not be saved.'))
    } finally {
      setBusy(null)
    }
  }

  const broken = rows.filter(hasProblems)
  const ready = rows.length - broken.length
  const unpaidTotal = rows
    .filter((row) => !hasProblems(row) && row.has_loan && row.status !== 'paid')
    .reduce((total, row) => total + (Number(row.amount) || 0), 0)
  // Rows that need attention come first.
  const ordered = [...rows].sort((a, b) => Number(b.editing) - Number(a.editing) || a.key - b.key)

  return (
    <>
      <PageHeader
        eyebrow="Borrowers and loans"
        title="Import borrowers"
        description="Bring your list in from Excel or a photo. You check every line before anything is saved."
        actions={<Link to="/app/borrowers" className="btn-secondary-link"><ArrowLeft size={15} weight="bold" aria-hidden="true" /> Back to borrowers</Link>}
      />

      <ol className="ws-steps" aria-label="Progress">
        {['Choose', 'Check', 'Done'].map((name, index) => (
          <li key={name} aria-current={step === index + 1 ? 'step' : undefined} className={step > index + 1 ? 'is-past' : undefined}>
            <span className="font-mono">{index + 1}</span> {name}
          </li>
        ))}
      </ol>

      {error ? <p role="alert" className="ws-inline-error mb-4">{error}</p> : null}

      {step === 1 ? (
        <>
          <h2 ref={heading} tabIndex={-1} className="sr-only">Choose how to add borrowers</h2>
          {added ? <p role="status" className="ws-inline-success mb-4">Borrower added. <Link to="/app/borrowers" className="font-semibold underline">See your loan book</Link></p> : null}
          <p role="status" className={busy === 'reading' ? 'ws-reading' : 'sr-only'}>
            {busy === 'reading' ? 'Reading your list. A photo can take a few seconds.' : ''}
          </p>
          <div className="ws-choices">
            <Choice
              icon={<FileXls size={28} weight="duotone" />}
              title="Excel or CSV file"
              text="Drop the file here, or choose it. Up to 500 rows."
              button="Choose file"
              accept=".xlsx,.csv,text/csv"
              disabled={busy !== null}
              onFile={(file) => void open(file)}
              extra={
                <a className="ws-text-link" href="/paypulse-borrowers-template.xlsx" download>
                  <DownloadSimple size={15} weight="bold" aria-hidden="true" /> Get the Excel template
                </a>
              }
            />
            <Choice
              icon={<Camera size={28} weight="duotone" />}
              title="Photo of your register"
              text="Take a clear, straight photo in good light, about 20 lines at a time."
              button="Take or choose photo"
              accept="image/jpeg,image/png,image/webp"
              disabled={busy !== null}
              onFile={(file) => void open(file)}
              extra={<span className="ws-choice-note">The photo is sent to an AI service to be read. PayPulse does not keep it.</span>}
            />
            <div className="ws-choice">
              <span className="ws-choice-icon"><Keyboard size={28} weight="duotone" /></span>
              <h3>Type one in</h3>
              <p>One short form for the borrower and their loan.</p>
              <Button variant="secondary" disabled={busy !== null} onClick={() => setTyping(true)}>Open the form</Button>
            </div>
          </div>
        </>
      ) : null}

      {step === 2 && review ? (
        <>
          <h2 ref={heading} tabIndex={-1} className="ws-section-title">Check {plural(rows.length, 'row')} from {review.name}</h2>
          <p role="status" className="ws-section-sub">
            {ready} ready{broken.length > 0 ? `, ${broken.length} ${broken.length === 1 ? 'needs' : 'need'} attention` : ''}. Unpaid loans in the ready rows:{' '}
            <strong className="font-mono">{formatWorkspaceMoney(unpaidTotal, workspace.currency)}</strong>
          </p>
          {review.notes.map((note) => <p key={note} className="ws-inline-warn mt-3">{note}</p>)}

          <div className={review.photoUrl ? 'ws-review-split' : 'mt-4'}>
            {review.photoUrl ? (
              <figure className="ws-photo">
                <a href={review.photoUrl} target="_blank" rel="noreferrer">
                  <img src={review.photoUrl} alt="The photo you chose. Open it to see it larger." />
                </a>
              </figure>
            ) : null}
            <ul className="ws-rows">
              {ordered.map((row) => {
                const who = row.full_name || `row ${row.key + 1}`
                return (
                  <li
                    key={row.key}
                    className={`ws-row ${hasProblems(row) ? 'has-problem' : ''}`}
                    onBlur={(event) => {
                      if (dirty && !event.currentTarget.contains(event.relatedTarget)) void check(rows)
                    }}
                  >
                    {row.editing ? (
                      <div className="ws-row-fields">
                        {COLUMNS.map(({ field, label }) => (
                          <label key={field} className="ws-field">
                            <span>{label}</span>
                            {field === 'status' ? (
                              <select
                                className="form-control"
                                value={row.status}
                                aria-label={`${label} for ${who}`}
                                aria-invalid={row.problems.status ? true : undefined}
                                onChange={(event) => change(row.key, field, event.target.value)}
                              >
                                {['', 'pending', 'paid'].includes(row.status) ? null : <option value={row.status}>{row.status}</option>}
                                <option value={row.status === 'pending' ? 'pending' : ''}>No</option>
                                <option value="paid">Yes, paid</option>
                              </select>
                            ) : (
                            <input
                              className="form-control"
                              value={row[field]}
                              type={field === 'due_date' && (!row[field] || /^\d{4}-\d{2}-\d{2}$/.test(row[field])) ? 'date' : 'text'}
                              aria-label={`${label} for ${who}`}
                              aria-invalid={row.problems[field] ? true : undefined}
                              onChange={(event) => change(row.key, field, event.target.value)}
                            />
                            )}
                            {row.problems[field] ? <small className="ws-field-error">{row.problems[field]}</small> : null}
                          </label>
                        ))}
                      </div>
                    ) : (
                      <div className="ws-row-line">
                        <span>
                          <strong>{row.full_name}</strong>
                          <small className="font-mono">{row.phone}</small>
                        </span>
                        <span className="font-mono">
                          {row.has_loan ? (
                            <>
                              <strong>{formatWorkspaceMoney(Number(row.amount), workspace.currency)}</strong>
                              <small>{formatWorkspaceDate(row.due_date)}{row.invoice_number ? `, ${row.invoice_number}` : ''}</small>
                            </>
                          ) : (
                            <small>No loan</small>
                          )}
                        </span>
                        <span className="ws-row-tags">
                          {row.known_borrower ? <span className="status-pill status-info">Already a borrower</span> : null}
                          {row.status === 'paid' ? <span className="status-pill status-emerald">Paid</span> : null}
                        </span>
                      </div>
                    )}
                    <div className="ws-row-actions">
                      {row.editing ? null : (
                        <Button
                          size="sm"
                          variant="ghost"
                          aria-label={`Edit ${who}`}
                          icon={<PencilSimple size={14} weight="bold" />}
                          onClick={() => setRows((current) => current.map((item) => (item.key === row.key ? { ...item, editing: true } : item)))}
                        >
                          Edit
                        </Button>
                      )}
                      <Button size="sm" variant="ghost" aria-label={`Leave out ${who}`} icon={<Trash size={14} weight="bold" />} onClick={() => remove([row.key])}>
                        Leave out
                      </Button>
                    </div>
                  </li>
                )
              })}
            </ul>
          </div>

          <div className="ws-save-bar">
            {rows.length === 0 ? (
              <p className="ws-section-sub">No rows left.</p>
            ) : (
              <label className="ws-confirm">
                <input type="checkbox" checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} />
                <span>I checked the names, numbers and amounts.</span>
              </label>
            )}
            <div>
              <Button variant="secondary" onClick={startAgain}>Start again</Button>
              {broken.length > 0 && ready > 0 ? (
                <Button variant="secondary" onClick={() => remove(broken.map((row) => row.key))}>
                  Leave out {plural(broken.length, 'row')} with problems
                </Button>
              ) : null}
              <Button
                loading={busy === 'saving'}
                disabled={!confirmed || rows.length === 0 || (broken.length > 0 && !dirty)}
                onClick={() => void save()}
              >
                Add {plural(rows.length, 'row')}
              </Button>
            </div>
          </div>
        </>
      ) : null}

      {done ? (
        <Card className="ws-done">
          <CheckCircle size={44} weight="duotone" aria-hidden="true" />
          <h2 ref={heading} tabIndex={-1}>
            Added {plural(done.borrowers_added, 'borrower')} and {plural(done.loans_added, 'loan')}
          </h2>
          <p>Nothing was sent to anyone. Reminders are only sent after your team approves them.</p>
          <div>
            <Link to="/app/borrowers" className="btn-secondary-link">See your loan book</Link>
            <Link to="/app/due-queue" className="btn-secondary-link">See who is due</Link>
            <Button variant="ghost" onClick={startAgain}>Import another list</Button>
          </div>
        </Card>
      ) : null}

      {typing ? (
        <AddBorrowerDialog
          workspace={workspace}
          onClose={() => setTyping(false)}
          onSaved={() => {
            setTyping(false)
            setAdded(true)
          }}
        />
      ) : null}
    </>
  )
}

interface ChoiceProps {
  icon: React.ReactNode
  title: string
  text: string
  button: string
  accept: string
  disabled: boolean
  onFile: (file: File | undefined) => void
  extra: React.ReactNode
}

function Choice({ icon, title, text, button, accept, disabled, onFile, extra }: ChoiceProps) {
  const [over, setOver] = useState(false)
  function drop(event: DragEvent) {
    event.preventDefault()
    setOver(false)
    if (!disabled) onFile(event.dataTransfer.files[0])
  }
  return (
    <div
      className={`ws-choice is-drop ${over ? 'is-over' : ''}`}
      onDragOver={(event) => {
        event.preventDefault()
        setOver(true)
      }}
      onDragLeave={() => setOver(false)}
      onDrop={drop}
    >
      <span className="ws-choice-icon">{icon}</span>
      <h3>{title}</h3>
      <p>{text}</p>
      <label className={`ws-file ${disabled ? 'is-off' : ''}`}>
        {button}
        <input
          type="file"
          accept={accept}
          disabled={disabled}
          onChange={(event) => {
            onFile(event.target.files?.[0])
            event.target.value = ''
          }}
        />
      </label>
      {extra}
    </div>
  )
}
