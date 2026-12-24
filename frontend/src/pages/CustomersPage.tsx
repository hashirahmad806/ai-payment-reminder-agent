import { CaretRight, MagnifyingGlass } from '@phosphor-icons/react'
import { useCallback, useEffect, useState } from 'react'
import { apiClient } from '../lib/api'
import { formatPhoneDisplay, formatPKR, formatShortDate } from '../lib/formatters'
import type { ConnectionSettings, CustomerRecord, PaymentRecord } from '../types/api'
import { StatusBadge } from '../components/ui/Badge'
import { Card } from '../components/ui/Card'
import { Modal } from '../components/ui/Modal'
import { TableSkeleton } from '../components/ui/Skeleton'

interface CustomersPageProps {
  settings: ConnectionSettings
  refreshNonce: number
  onError: (err: unknown) => void
}

type PaymentStatusTab = 'all' | 'overdue' | 'pending' | 'paid'

export function CustomersPage({
  settings,
  refreshNonce,
  onError,
}: CustomersPageProps) {
  const [viewMode, setViewMode] = useState<'customers' | 'payments'>('customers')
  const [query, setQuery] = useState('')
  const [paymentStatus, setPaymentStatus] = useState<PaymentStatusTab>('all')
  const [customers, setCustomers] = useState<CustomerRecord[]>([])
  const [payments, setPayments] = useState<PaymentRecord[]>([])
  const [outstanding, setOutstanding] = useState<number>(0)
  const [loading, setLoading] = useState(true)

  const [selectedCustomer, setSelectedCustomer] = useState<CustomerRecord | null>(null)
  const [customerPayments, setCustomerPayments] = useState<PaymentRecord[]>([])
  const [loadingCustomerModal, setLoadingCustomerModal] = useState(false)

  const loadDirectory = useCallback(async () => {
    setLoading(true)
    try {
      if (viewMode === 'customers') {
        const res = await apiClient.getCustomers(settings, query)
        setCustomers(res.customers)
      } else {
        const res = await apiClient.getPayments(settings, paymentStatus)
        setPayments(res.payments)
        setOutstanding(res.total_outstanding_amount)
      }
    } catch (err) {
      onError(err)
    } finally {
      setLoading(false)
    }
  }, [settings, viewMode, query, paymentStatus, onError])

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadDirectory()
    }, 180)
    return () => window.clearTimeout(timer)
  }, [loadDirectory, refreshNonce])

  async function handleInspectCustomer(customer: CustomerRecord) {
    setSelectedCustomer(customer)
    setLoadingCustomerModal(true)
    try {
      const res = await apiClient.getCustomerPayments(settings, customer.customer_id)
      setCustomerPayments(res.payments)
    } catch (err) {
      onError(err)
    } finally {
      setLoadingCustomerModal(false)
    }
  }

  return (
    <div className="space-y-5 animate-fade-up">
      <Card className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 bg-[var(--color-surface-subtle)] p-1 rounded-lg">
            <button
              type="button"
              onClick={() => setViewMode('customers')}
              className={[
                'px-3.5 py-1.5 rounded-md text-xs transition-all',
                viewMode === 'customers'
                  ? 'bg-[var(--color-surface)] text-[var(--color-ink)] font-semibold shadow-xs'
                  : 'text-[var(--color-ink-muted)] font-medium hover:text-[var(--color-ink)]',
              ].join(' ')}
            >
              Customers Directory
            </button>
            <button
              type="button"
              onClick={() => setViewMode('payments')}
              className={[
                'px-3.5 py-1.5 rounded-md text-xs transition-all',
                viewMode === 'payments'
                  ? 'bg-[var(--color-surface)] text-[var(--color-ink)] font-semibold shadow-xs'
                  : 'text-[var(--color-ink-muted)] font-medium hover:text-[var(--color-ink)]',
              ].join(' ')}
            >
              Invoices Ledger
            </button>
          </div>

          {viewMode === 'payments' && (
            <div className="flex flex-wrap items-center gap-1 bg-[var(--color-surface-subtle)] p-1 rounded-lg">
              {(['all', 'overdue', 'pending', 'paid'] as PaymentStatusTab[]).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setPaymentStatus(tab)}
                  className={[
                    'px-2.5 py-1 rounded-md text-xs capitalize transition-all',
                    paymentStatus === tab
                      ? 'bg-[var(--color-surface)] text-[var(--color-ink)] font-semibold shadow-xs'
                      : 'text-[var(--color-ink-muted)] font-medium hover:text-[var(--color-ink)]',
                  ].join(' ')}
                >
                  {tab}
                </button>
              ))}
            </div>
          )}
        </div>

        {viewMode === 'customers' ? (
          <div className="relative w-full md:w-72">
            <MagnifyingGlass
              size={15}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--color-ink-muted)]"
            />
            <input
              type="text"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search name, phone, ID, email..."
              aria-label="Search customers"
              className="w-full h-9 pl-9 pr-3 rounded-lg border border-[var(--color-border)] text-xs text-[var(--color-ink)] focus:outline-none focus:border-[var(--color-primary)]"
            />
          </div>
        ) : (
          <div className="text-xs font-medium text-[var(--color-ink-muted)]">
            Unpaid Balance:{' '}
            <span className="font-mono font-bold text-[var(--color-ink)]">
              {formatPKR(outstanding)}
            </span>
          </div>
        )}
      </Card>

      <Card className="overflow-hidden">
        {loading ? (
          <TableSkeleton rows={6} />
        ) : viewMode === 'customers' ? (
          customers.length === 0 ? (
            <div className="p-12 text-center text-xs text-[var(--color-ink-muted)]">
              No matching customers found.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[var(--color-surface-subtle)]/60 text-[11px] font-semibold uppercase tracking-wider text-[var(--color-ink-muted)] border-b border-[var(--color-border)]">
                    <th className="py-3 px-6">ID</th>
                    <th className="py-3 px-4">Customer Name</th>
                    <th className="py-3 px-4">WhatsApp Phone</th>
                    <th className="py-3 px-4">Email</th>
                    <th className="py-3 px-6 text-right">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-border)] text-sm">
                  {customers.map((customer) => (
                    <tr
                      key={customer.customer_id}
                      onClick={() => void handleInspectCustomer(customer)}
                      className="hover:bg-[var(--color-surface-subtle)]/40 transition-colors cursor-pointer"
                    >
                      <td className="py-3.5 px-6 font-mono text-xs font-semibold text-[var(--color-ink)]">
                        {customer.customer_id}
                      </td>
                      <td className="py-3.5 px-4 font-semibold text-[var(--color-ink)]">
                        {customer.full_name}
                      </td>
                      <td className="py-3.5 px-4 font-mono text-xs text-[var(--color-ink-secondary)]">
                        {formatPhoneDisplay(customer.phone)}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-[var(--color-ink-muted)]">
                        {customer.email || '—'}
                      </td>
                      <td className="py-3.5 px-6 text-right">
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--color-primary-ink)]">
                          <span>Invoices</span>
                          <CaretRight size={13} weight="bold" />
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : payments.length === 0 ? (
          <div className="p-12 text-center text-xs text-[var(--color-ink-muted)]">
            No invoices found for status {paymentStatus}.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[var(--color-surface-subtle)]/60 text-[11px] font-semibold uppercase tracking-wider text-[var(--color-ink-muted)] border-b border-[var(--color-border)]">
                  <th className="py-3 px-6">Invoice #</th>
                  <th className="py-3 px-4">Customer</th>
                  <th className="py-3 px-4">Due Date</th>
                  <th className="py-3 px-4 text-right">Amount</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-6">Paid Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border)] text-sm">
                {payments.map((payment) => (
                  <tr
                    key={payment.payment_id}
                    className="hover:bg-[var(--color-surface-subtle)]/40 transition-colors"
                  >
                    <td className="py-3.5 px-6 font-mono text-xs font-semibold text-[var(--color-ink)]">
                      {payment.invoice_number}
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="flex flex-col">
                        <span className="font-semibold text-[var(--color-ink)]">
                          {payment.customer_name || payment.customer_id}
                        </span>
                        {payment.phone && (
                          <span className="font-mono text-[11px] text-[var(--color-ink-muted)]">
                            {formatPhoneDisplay(payment.phone)}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-xs text-[var(--color-ink-secondary)]">
                      {formatShortDate(payment.due_date)}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono font-semibold tabular-nums text-[var(--color-ink)]">
                      {formatPKR(payment.amount)}
                    </td>
                    <td className="py-3.5 px-4">
                      <StatusBadge status={payment.status} />
                    </td>
                    <td className="py-3.5 px-6 text-xs text-[var(--color-ink-muted)]">
                      {payment.paid_date ? formatShortDate(payment.paid_date) : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Modal
        open={Boolean(selectedCustomer)}
        onClose={() => setSelectedCustomer(null)}
        title={selectedCustomer ? `${selectedCustomer.full_name} (${selectedCustomer.customer_id})` : ''}
        subtitle={
          selectedCustomer
            ? `${formatPhoneDisplay(selectedCustomer.phone)} · ${selectedCustomer.email || 'No email on file'}`
            : undefined
        }
      >
        {loadingCustomerModal ? (
          <TableSkeleton rows={3} />
        ) : customerPayments.length === 0 ? (
          <p className="text-xs text-[var(--color-ink-muted)]">
            No payment records associated with this customer.
          </p>
        ) : (
          <div className="space-y-2.5">
            {customerPayments.map((payment) => (
              <div
                key={payment.payment_id}
                className="p-3.5 rounded-xl bg-[var(--color-surface-subtle)] border border-[var(--color-border)] flex items-center justify-between gap-3"
              >
                <div>
                  <p className="font-mono text-xs font-bold text-[var(--color-ink)]">
                    {payment.invoice_number}
                  </p>
                  <p className="text-xs text-[var(--color-ink-muted)] mt-0.5">
                    Due {formatShortDate(payment.due_date)}
                  </p>
                </div>
                <div className="text-right space-y-1">
                  <p className="font-mono text-xs font-bold tabular-nums text-[var(--color-ink)]">
                    {formatPKR(payment.amount)}
                  </p>
                  <StatusBadge status={payment.status} />
                </div>
              </div>
            ))}
          </div>
        )}
      </Modal>
    </div>
  )
}
