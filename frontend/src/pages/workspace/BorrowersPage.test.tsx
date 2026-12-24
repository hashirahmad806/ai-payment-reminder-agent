import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { expect, it, vi } from 'vitest'
import { BorrowersPage } from './BorrowersPage'

const mocks = vi.hoisted(() => ({
  listCustomers: vi.fn(),
  listPayments: vi.fn(),
  saveImport: vi.fn(),
  updatePayment: vi.fn(),
  auth: {
    config: { baseUrl: '', apiKey: '', token: 't' },
    can: () => true,
    activeWorkspace: { id: 'cmp_1', name: 'Demo Finance', currency: 'PKR' },
  },
}))
vi.mock('../../lib/workspaceApi', () => ({ workspaceApi: mocks }))
vi.mock('../../state/AuthContext', () => ({ useAuth: () => mocks.auth }))

it('saves the borrower details that were typed', async () => {
  mocks.listCustomers.mockResolvedValue({ query: '', count: 0, customers: [] })
  mocks.listPayments.mockResolvedValue({ payments: [] })
  mocks.saveImport
    .mockResolvedValueOnce({ saved: false, rows: [{ problems: { phone: 'That number is too short.' } }] })
    .mockResolvedValue({ saved: true, rows: [] })
  const user = userEvent.setup()
  render(<MemoryRouter><BorrowersPage /></MemoryRouter>)

  await screen.findByText('No borrowers yet')
  await user.click(screen.getAllByRole('button', { name: 'Add borrower' })[0])
  const dialog = within(screen.getByRole('dialog'))
  await user.type(dialog.getByLabelText('Full name'), 'Bilal Ahmed')
  await user.type(dialog.getByLabelText(/WhatsApp number/), '+923005550102')
  await user.click(dialog.getByRole('button', { name: 'Add borrower' }))

  expect(await dialog.findByText('That number is too short.')).toBeInTheDocument()
  expect(dialog.getByLabelText(/WhatsApp number/)).toHaveAttribute('aria-invalid', 'true')

  await user.type(dialog.getByLabelText(/Amount/), '500')
  await user.click(dialog.getByRole('button', { name: 'Add borrower' }))
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  expect(mocks.saveImport).toHaveBeenLastCalledWith(
    expect.anything(),
    'cmp_1',
    [expect.objectContaining({ full_name: 'Bilal Ahmed', phone: '+923005550102', amount: '500' })],
    'form',
  )
})

it('lists loans first, finds one by invoice and marks it paid', async () => {
  mocks.listCustomers.mockResolvedValue({ query: '', count: 1, customers: [{ customer_id: 'C1', full_name: 'Ayesha Khan', phone: '+923005550100', email: null }] })
  const loan = { customer_id: 'C1', customer_name: 'Ayesha Khan', amount: 45000, currency: 'PKR', due_date: '2026-12-20', status: 'overdue' }
  mocks.listPayments.mockResolvedValue({ payments: [{ ...loan, payment_id: 'P1', invoice_number: 'INV-1' }, { ...loan, payment_id: 'P2', invoice_number: 'INV-2' }] })
  mocks.updatePayment.mockResolvedValue({})
  const user = userEvent.setup()
  render(<MemoryRouter><BorrowersPage /></MemoryRouter>)

  await user.type(await screen.findByRole('searchbox'), 'inv-2')
  expect(screen.queryByText('INV-1')).not.toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Mark INV-2 paid' }))
  expect(mocks.updatePayment).toHaveBeenCalledWith(expect.anything(), 'cmp_1', 'P2', { status: 'paid' })

  await user.click(screen.getByRole('button', { name: /^Borrowers/ }))
  expect(screen.getByRole('button', { name: 'Add payment for Ayesha Khan' })).toBeInTheDocument()
})

it('offers to undo a loan marked paid by mistake, and puts its old status back', async () => {
  const loan = { payment_id: 'P1', invoice_number: 'INV-1', customer_id: 'C1', customer_name: 'Ayesha Khan', amount: 45000, currency: 'PKR', due_date: '2026-12-20', status: 'overdue' }
  mocks.listCustomers.mockResolvedValue({ query: '', count: 0, customers: [] })
  mocks.listPayments.mockImplementation(async () => ({ payments: [{ ...loan }] }))
  mocks.updatePayment.mockImplementation(async (_config, _company, _id, change: { status: string }) => {
    loan.status = change.status
  })
  const user = userEvent.setup()
  render(<MemoryRouter><BorrowersPage /></MemoryRouter>)

  await user.click(await screen.findByRole('button', { name: 'Mark INV-1 paid' }))
  await user.click(await screen.findByRole('button', { name: 'Undo: INV-1 is not paid' }))
  expect(mocks.updatePayment).toHaveBeenLastCalledWith(expect.anything(), 'cmp_1', 'P1', { status: 'overdue' })
  expect(await screen.findByRole('button', { name: 'Mark INV-1 paid' })).toBeEnabled()
  expect(screen.getByRole('status')).toHaveTextContent('INV-1 is unpaid again.')
})

it('offers no undo for loans that were already paid', async () => {
  const loan = { payment_id: 'P1', invoice_number: 'INV-1', customer_id: 'C1', customer_name: 'Ayesha Khan', amount: 45000, currency: 'PKR', due_date: '2026-12-20', status: 'paid' }
  mocks.listCustomers.mockResolvedValue({ query: '', count: 0, customers: [] })
  mocks.listPayments.mockResolvedValue({ payments: [loan] })
  render(<MemoryRouter><BorrowersPage /></MemoryRouter>)
  expect(await screen.findByText('Completed')).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /^Undo/ })).not.toBeInTheDocument()
})
