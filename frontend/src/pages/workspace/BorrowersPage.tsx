import { ArrowCounterClockwise, MagnifyingGlass, Plus, UsersThree } from '@phosphor-icons/react'
import { useCallback, useState, type FormEvent } from 'react'
import { useSearchParams } from 'react-router-dom'
import { StatusBadge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { Modal } from '../../components/ui/Modal'
import {
  PageHeader,
  WorkspaceEmptyState,
  WorkspaceErrorState,
  WorkspaceSkeletonRows,
} from '../../components/workspace/WorkspaceStates'
import { formatWorkspaceDate, formatWorkspaceMoney } from '../../lib/formatWorkspace'
import { errorText, useAsyncData } from '../../lib/useAsyncData'
import { workspaceApi } from '../../lib/workspaceApi'
import { useAuth } from '../../state/AuthContext'
import type { WorkspaceCustomer, WorkspacePayment, WorkspaceSummary } from '../../types/workspace'

export function BorrowersPage() {
  const { activeWorkspace } = useAuth()
  if (!activeWorkspace) return null
  return <BorrowersView key={activeWorkspace.id} workspace={activeWorkspace} />
}

type Dialog = { kind: 'borrower' } | { kind: 'payment'; customer: WorkspaceCustomer }

function BorrowersView({ workspace }: { workspace: WorkspaceSummary }) {
  const { config, can } = useAuth()
  const [params, setParams] = useSearchParams()
  const [search, setSearch] = useState('')
  const [view, setView] = useState<'loans' | 'people'>('loans')
  const [dialog, setDialog] = useState<Dialog | null>(null)
  const [saving, setSaving] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  // Loans marked paid during this visit, with the status an undo puts back.
  const [undoable, setUndoable] = useState<Record<string, WorkspacePayment['status']>>({})
  const [announcement, setAnnouncement] = useState('')

  const load = useCallback(async () => {
    const [people, ledger] = await Promise.all([
      workspaceApi.listCustomers(config, workspace.id),
      workspaceApi.listPayments(config, workspace.id),
    ])
    return { customers: people.customers, payments: ledger.payments }
  }, [config, workspace.id])
  const { data, error, loading, reload } = useAsyncData(load, 'Unable to load borrowers.')

  const canWrite = can('write')
  const focusId = params.get('borrower')
  const query = search.trim().toLowerCase()
  const customers = (data?.customers ?? []).filter((customer) =>
    focusId
      ? customer.customer_id === focusId
      : [customer.full_name, customer.phone, customer.email ?? '', customer.customer_id].some((value) =>
          value.toLowerCase().includes(query),
        ),
  )

  const showLoans = view === 'loans' && !focusId && (data?.payments.length ?? 0) > 0
  const loans = (data?.payments ?? []).filter((payment) =>
    [payment.customer_name, payment.invoice_number].some((value) => value.toLowerCase().includes(query)),
  )

  function switchView(next: 'loans' | 'people') {
    setView(next)
    setSearch('')
  }

  async function changeStatus(payment: WorkspacePayment, status: WorkspacePayment['status']) {
    setSaving(payment.payment_id)
    setActionError(null)
    try {
      await workspaceApi.updatePayment(config, workspace.id, payment.payment_id, { status })
      const paid = status === 'paid'
      if (paid) setUndoable((current) => ({ ...current, [payment.payment_id]: payment.status }))
      setAnnouncement(paid ? `${payment.invoice_number} is marked paid. You can undo this.` : `${payment.invoice_number} is unpaid again.`)
      reload()
    } catch (caught) {
      setActionError(errorText(caught, 'The payment could not be updated.'))
    } finally {
      setSaving(null)
    }
  }

  function saved() {
    setDialog(null)
    reload()
  }

  const addButton = canWrite ? (
    <Button icon={<Plus size={16} weight="bold" />} onClick={() => setDialog({ kind: 'borrower' })}>
      Add borrower
    </Button>
  ) : null

  const payAction = (payment: WorkspacePayment) => {
    const paid = payment.status === 'paid'
    const before = undoable[payment.payment_id]
    if (!canWrite || (paid && !before)) return paid ? <span className="ws-muted">Completed</span> : null
    return (
      <Button
        size="sm"
        variant={paid ? 'ghost' : 'secondary'}
        loading={saving === payment.payment_id}
        disabled={saving !== null}
        icon={paid ? <ArrowCounterClockwise size={14} weight="bold" /> : undefined}
        aria-label={paid ? `Undo: ${payment.invoice_number} is not paid` : `Mark ${payment.invoice_number} paid`}
        onClick={() => void changeStatus(payment, paid ? before : 'paid')}
      >
        {paid ? 'Undo' : 'Mark paid'}
      </Button>
    )
  }

  return (
    <>
      <PageHeader eyebrow="Borrowers and loans" title="Your loan book" description="Everyone you lend to, with their open payments." actions={addButton} />

      <p role="status" className="sr-only">{announcement}</p>
      {actionError ? <p role="alert" className="ws-inline-error mb-4">{actionError}</p> : null}

      {error ? (
        <WorkspaceErrorState message={error} onRetry={reload} />
      ) : loading ? (
        <Card><WorkspaceSkeletonRows /></Card>
      ) : (
        <>
          {focusId ? (
            <Button variant="secondary" className="mb-4" onClick={() => setParams({}, { replace: true })}>
              Show all borrowers
            </Button>
          ) : (
            <div className="ws-toolbar">
              {(data?.payments.length ?? 0) > 0 ? (
                <div className="ws-tabs" role="group" aria-label="Choose a view">
                  <button type="button" className={`ws-tab ${showLoans ? 'active' : ''}`} aria-pressed={showLoans} onClick={() => switchView('loans')}>
                    Loans <span className="font-mono">{data?.payments.length}</span>
                  </button>
                  <button type="button" className={`ws-tab ${showLoans ? '' : 'active'}`} aria-pressed={!showLoans} onClick={() => switchView('people')}>
                    Borrowers <span className="font-mono">{data?.customers.length}</span>
                  </button>
                </div>
              ) : null}
              <label className="ws-search">
                <span className="sr-only">Search borrowers and loans</span>
                <MagnifyingGlass size={16} aria-hidden="true" />
                <input
                  type="search"
                  className="form-control"
                  placeholder={showLoans ? 'Search by name or invoice' : 'Search by name, phone or email'}
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                />
              </label>
            </div>
          )}

          {showLoans ? (
            <div className="data-table-wrap">
              {/* Phones show each row as a card. The roles keep it a table for screen readers. */}
              <table role="table" className="ledger-table ws-table-cards">
                <thead role="rowgroup">
                  <tr role="row">
                    {['Invoice', 'Borrower', 'Amount', 'Return date', 'Status', 'Action'].map((name) => <th key={name} role="columnheader">{name}</th>)}
                  </tr>
                </thead>
                <tbody role="rowgroup">
                  {loans.map((payment) => (
                    <tr key={payment.payment_id} role="row">
                      <td role="cell" className="ws-cell-invoice font-mono"><strong>{payment.invoice_number}</strong></td>
                      <td role="cell" className="ws-cell-name">{payment.customer_name}</td>
                      <td role="cell" className="ws-cell-amount font-mono"><strong>{formatWorkspaceMoney(payment.amount, payment.currency)}</strong></td>
                      <td role="cell" className="ws-cell-date font-mono">{formatWorkspaceDate(payment.due_date)}</td>
                      <td role="cell" className="ws-cell-status"><StatusBadge status={payment.status} /></td>
                      <td role="cell" className="ws-cell-action">{payAction(payment)}</td>
                    </tr>
                  ))}
                  {loans.length === 0 ? <tr role="row"><td role="cell" className="ws-cell-wide" colSpan={6}>No match. Try a different name or invoice number.</td></tr> : null}
                </tbody>
              </table>
            </div>
          ) : (
          <Card className="overflow-hidden">
            {customers.length === 0 ? (
              <WorkspaceEmptyState
                icon={<UsersThree size={22} weight="duotone" />}
                title={data?.customers.length ? 'No match' : 'No borrowers yet'}
                description={
                  data?.customers.length
                    ? 'Try a different name or phone number.'
                    : 'Add your first borrower, then record what they owe.'
                }
                action={data?.customers.length ? undefined : addButton}
              />
            ) : (
              <ul>
                {customers.map((customer) => {
                  const payments = (data?.payments ?? []).filter(
                    (payment) => payment.customer_id === customer.customer_id,
                  )
                  return (
                    <li key={customer.customer_id} className="ws-borrower">
                      <div className="min-w-0">
                        <h2 className="truncate text-sm font-bold">{customer.full_name}</h2>
                        <p className="ws-mono mt-1 text-xs text-[var(--color-ink-muted)]">{customer.phone}</p>
                        {customer.email ? (
                          <p className="truncate text-xs text-[var(--color-ink-muted)]">{customer.email}</p>
                        ) : null}
                        {canWrite ? (
                          <Button
                            size="sm"
                            variant="secondary"
                            className="mt-3"
                            aria-label={`Add payment for ${customer.full_name}`}
                            onClick={() => setDialog({ kind: 'payment', customer })}
                          >
                            Add payment
                          </Button>
                        ) : null}
                      </div>
                      {payments.length > 0 ? (
                        <ul className="ws-borrower-payments">
                          {payments.map((payment) => (
                            <li key={payment.payment_id}>
                              <span className="ws-mono font-semibold">{formatWorkspaceMoney(payment.amount, payment.currency)}</span>
                              <span className="ws-mono text-xs text-[var(--color-ink-muted)]">
                                {payment.invoice_number}, due {formatWorkspaceDate(payment.due_date)}
                              </span>
                              <StatusBadge status={payment.status} />
                              {payment.status !== 'paid' || undoable[payment.payment_id] ? payAction(payment) : null}
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="text-sm text-[var(--color-ink-muted)]">No payments recorded.</p>
                      )}
                    </li>
                  )
                })}
              </ul>
            )}
          </Card>
          )}
        </>
      )}

      {dialog?.kind === 'borrower' ? (
        <BorrowerDialog
          workspaceId={workspace.id}
          onClose={() => setDialog(null)}
          onSaved={() => {
            switchView('people')
            saved()
          }}
        />
      ) : null}
      {dialog?.kind === 'payment' ? (
        <PaymentDialog workspace={workspace} customer={dialog.customer} onClose={() => setDialog(null)} onSaved={saved} />
      ) : null}
    </>
  )
}

function useSave(onSaved: () => void, fallback: string) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  async function save(action: () => Promise<unknown>) {
    setBusy(true)
    setError(null)
    try {
      await action()
      onSaved()
    } catch (caught) {
      setError(errorText(caught, fallback))
      setBusy(false)
    }
  }
  return { busy, error, save }
}

function BorrowerDialog({ workspaceId, onClose, onSaved }: { workspaceId: string; onClose: () => void; onSaved: () => void }) {
  const { config } = useAuth()
  const { busy, error, save } = useSave(onSaved, 'The borrower could not be added.')

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const email = String(form.get('email') ?? '').trim()
    void save(() =>
      workspaceApi.createCustomer(config, workspaceId, {
        full_name: String(form.get('full_name') ?? '').trim(),
        phone: String(form.get('phone') ?? '').trim(),
        ...(email ? { email } : {}),
      }),
    )
  }

  return (
    <Modal open title="Add borrower" onClose={onClose}>
      <form className="grid gap-4" onSubmit={submit}>
        {error ? <p role="alert" className="ws-inline-error">{error}</p> : null}
        <Field label="Full name"><input name="full_name" required pattern=".*\S.*" autoComplete="off" autoFocus className="form-control" /></Field>
        <Field label="WhatsApp number" hint="Include the country code, for example +92 300 1234567.">
          <input name="phone" type="tel" required pattern="[+0-9 \-]{8,20}" autoComplete="off" className="form-control font-mono" />
        </Field>
        <Field label="Email (optional)"><input name="email" type="email" autoComplete="off" className="form-control" /></Field>
        <Button type="submit" size="lg" loading={busy}>Add borrower</Button>
      </form>
    </Modal>
  )
}

function PaymentDialog({ workspace, customer, onClose, onSaved }: { workspace: WorkspaceSummary; customer: WorkspaceCustomer; onClose: () => void; onSaved: () => void }) {
  const { config } = useAuth()
  const { busy, error, save } = useSave(onSaved, 'The payment could not be added.')

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const dueDate = String(form.get('due_date') ?? '')
    const invoice = String(form.get('invoice_number') ?? '').trim()
    const now = new Date()
    const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
    void save(() =>
      workspaceApi.createPayment(config, workspace.id, {
        customer_id: customer.customer_id,
        amount: Number(form.get('amount')),
        due_date: dueDate,
        currency: workspace.currency,
        status: dueDate < today ? 'overdue' : 'pending',
        ...(invoice ? { invoice_number: invoice } : {}),
      }),
    )
  }

  return (
    <Modal open title="Add payment" subtitle={`For ${customer.full_name}`} onClose={onClose}>
      <form className="grid gap-4" onSubmit={submit}>
        {error ? <p role="alert" className="ws-inline-error">{error}</p> : null}
        <Field label={`Amount (${workspace.currency})`}>
          <input name="amount" type="number" inputMode="decimal" min="0.01" step="0.01" required autoFocus className="form-control font-mono" />
        </Field>
        <Field label="Due date"><input name="due_date" type="date" required className="form-control font-mono" /></Field>
        <Field label="Invoice number (optional)"><input name="invoice_number" autoComplete="off" className="form-control font-mono" /></Field>
        <Button type="submit" size="lg" loading={busy}>Add payment</Button>
      </form>
    </Modal>
  )
}

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="grid gap-1.5 text-sm font-semibold">
      {label}
      {children}
      {hint ? <span className="text-xs font-normal text-[var(--color-ink-muted)]">{hint}</span> : null}
    </label>
  )
}
