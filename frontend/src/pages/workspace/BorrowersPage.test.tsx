import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { expect, it, vi } from 'vitest'
import { BorrowersPage } from './BorrowersPage'

const mocks = vi.hoisted(() => ({
  listCustomers: vi.fn(),
  listPayments: vi.fn(),
  createCustomer: vi.fn(),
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
  mocks.createCustomer.mockResolvedValue({ customer: {} })
  const user = userEvent.setup()
  render(<MemoryRouter><BorrowersPage /></MemoryRouter>)

  await screen.findByText('No borrowers yet')
  await user.click(screen.getAllByRole('button', { name: 'Add borrower' })[0])
  const dialog = within(screen.getByRole('dialog'))
  await user.type(dialog.getByLabelText('Full name'), 'Bilal Ahmed')
  await user.type(dialog.getByLabelText(/WhatsApp number/), '+923005550102')
  await user.click(dialog.getByRole('button', { name: 'Add borrower' }))

  await waitFor(() =>
    expect(mocks.createCustomer).toHaveBeenCalledWith(expect.anything(), 'cmp_1', {
      full_name: 'Bilal Ahmed',
      phone: '+923005550102',
    }),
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
