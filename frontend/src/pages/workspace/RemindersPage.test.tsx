import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { WorkspaceReminder } from '../../types/workspace'
import { RemindersPage } from './RemindersPage'

const mocks = vi.hoisted(() => ({
  listReminders: vi.fn(),
  approveReminder: vi.fn(),
  sendReminders: vi.fn(),
  syncDelivery: vi.fn(),
  auth: {
    config: { baseUrl: '', apiKey: '', token: 't' },
    can: () => true,
    activeWorkspace: { id: 'cmp_1', name: 'Demo Finance', currency: 'PKR' },
  },
}))

vi.mock('../../lib/workspaceApi', () => ({ workspaceApi: mocks }))
vi.mock('../../state/AuthContext', () => ({ useAuth: () => mocks.auth }))

const reminder: WorkspaceReminder = {
  reminder_id: 7,
  customer_id: 'C1',
  customer_name: 'Ayesha Khan',
  phone: '+923005550101',
  payment_id: 'P1',
  invoice_number: 'INV-1',
  amount: 45000,
  currency: 'PKR',
  due_date: '2026-12-20',
  payment_status: 'overdue',
  reminder_type: 'overdue',
  status: 'pending',
  sent_at: null,
  whatsapp_message_id: null,
  delivery_status: null,
  failure_reason: null,
  message: 'Dear Ayesha Khan, PKR 45,000 is overdue.',
}

function show(item: WorkspaceReminder, url = '/app/reminders') {
  mocks.listReminders.mockResolvedValue({ status: 'all', count: 1, reminders: [item] })
  render(
    <MemoryRouter initialEntries={[url]}>
      <RemindersPage />
    </MemoryRouter>,
  )
}

describe('RemindersPage', () => {
  beforeEach(() => {
    mocks.approveReminder.mockResolvedValue({})
    mocks.sendReminders.mockResolvedValue({
      dry_run: true, total: 1, sent: 1, failed: 0, errors: [], results: [],
    })
  })

  it('shows the exact message and approves only after confirmation', async () => {
    const user = userEvent.setup()
    show(reminder)
    expect(await screen.findByText(reminder.message!)).toBeInTheDocument()
    const approve = screen.getByRole('button', { name: 'Approve' })
    expect(approve).toBeDisabled()

    await user.click(screen.getByRole('checkbox'))
    await user.click(approve)
    expect(mocks.approveReminder).toHaveBeenCalledWith(expect.anything(), 'cmp_1', 7, {
      decision: 'approved',
      reviewer_confirmed: true,
      allow_retry_failed: false,
    })
  })

  it('cannot approve a reminder whose message is missing', async () => {
    const user = userEvent.setup()
    show({ ...reminder, message: '' })
    await user.click(await screen.findByRole('checkbox'))
    expect(screen.getByRole('button', { name: 'Approve' })).toBeDisabled()
  })

  it('asks for explicit retry permission on failed reminders', async () => {
    const user = userEvent.setup()
    show({ ...reminder, status: 'failed' }, '/app/reminders?reminder=7')
    await user.click(await screen.findByRole('checkbox'))
    await user.click(screen.getByRole('button', { name: 'Approve retry' }))
    expect(mocks.approveReminder.mock.calls[0][3]).toMatchObject({ allow_retry_failed: true })
  })

  it('defaults to a test run and needs a separate confirmation to send live', async () => {
    const user = userEvent.setup()
    show({ ...reminder, status: 'approved' }, '/app/reminders?reminder=7')
    await user.click(await screen.findByRole('button', { name: 'Send this reminder' }))
    const dialog = within(screen.getByRole('dialog'))
    const live = dialog.getByRole('button', { name: 'Send live' })
    expect(live).toBeDisabled()

    await user.click(dialog.getByRole('button', { name: 'Test run (sends nothing)' }))
    await waitFor(() => expect(mocks.sendReminders).toHaveBeenCalledTimes(1))
    expect(mocks.sendReminders.mock.calls[0][2]).toEqual({ dry_run: true, reminder_id: 7 })
    expect(await dialog.findByText(/Nothing was sent/)).toBeInTheDocument()

    await user.click(dialog.getByRole('checkbox'))
    await user.click(live)
    await waitFor(() => expect(mocks.sendReminders).toHaveBeenCalledTimes(2))
    expect(mocks.sendReminders.mock.calls[1][2]).toEqual({ dry_run: false, reminder_id: 7 })
  })
  it('opens the send dialog outside the animated page and returns focus on close', async () => {
    const user = userEvent.setup()
    show({ ...reminder, status: 'approved' }, '/app/reminders?reminder=7')
    const opener = await screen.findByRole('button', { name: 'Send this reminder' })
    await user.click(opener)
    const dialog = screen.getByRole('dialog')
    expect(dialog.parentElement).toBe(document.body)
    expect(dialog.contains(document.activeElement)).toBe(true)
    await user.keyboard('{Escape}')
    expect(opener).toHaveFocus()
  })
})
