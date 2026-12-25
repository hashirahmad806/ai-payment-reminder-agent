import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, expect, it, vi } from 'vitest'
import { DueQueuePage } from './DueQueuePage'
import { OverviewPage } from './OverviewPage'
import { SettingsPage } from './SettingsPage'

const mocks = vi.hoisted(() => ({
  getSummary: vi.fn(),
  listPayments: vi.fn(),
  listReminders: vi.fn(),
  getDue: vi.fn(),
  createDrafts: vi.fn(),
  getConnections: vi.fn(),
  listMembers: vi.fn(),
  listInvitations: vi.fn().mockResolvedValue({ invitations: [] }),
  cancelInvitation: vi.fn(),
  removeMember: vi.fn(),
  createInvitation: vi.fn(),
  updateWorkspace: vi.fn(),
  can: vi.fn(),
}))
const auth = vi.hoisted(() => ({
  config: { baseUrl: '', apiKey: '', token: 't' },
  activeWorkspace: { id: 'cmp_1', name: 'Demo Finance', currency: 'PKR', lending_type: null, whatsapp_provider: null, ai_provider: null },
}))
vi.mock('../../lib/workspaceApi', () => ({ workspaceApi: mocks }))
vi.mock('../../state/AuthContext', () => ({ useAuth: () => ({ ...auth, can: mocks.can }) }))

const due = (id: string, name: string, type: string) => ({
  payment_id: id, customer_id: id, customer_name: name, phone: '+923005550100', invoice_number: `INV-${id}`, amount: 45000, currency: 'PKR', due_date: '2026-12-20', reminder_type: type,
})
const summary = { total_principal: 90000, total_expected_return: 90000, total_recovered: 0, overdue_exposure: 45000, borrowers_count: 2, loans_count: 2, pending_approval_count: 1, approved_ready_count: 0, survey_attention_count: 0 }

beforeEach(() => {
  mocks.can.mockReturnValue(true)
  mocks.getSummary.mockResolvedValue(summary)
  mocks.listPayments.mockResolvedValue({ payments: [
    { ...due('1', 'Later Borrower', ''), due_date: '2027-01-09', status: 'pending' },
    { ...due('2', 'Urgent Borrower', ''), due_date: '2026-12-01', status: 'overdue' },
    { ...due('3', 'Paid Borrower', ''), due_date: '2026-11-01', status: 'paid' },
  ] })
  mocks.listReminders.mockResolvedValue({ reminders: [] })
  mocks.getDue.mockResolvedValue({ eligible_payments: [due('1', 'Ayesha Khan', 'overdue'), due('2', 'Sana Malik', 'due_today')] })
})

it('overview lists open payments with the earliest first and leaves out paid ones', async () => {
  render(<MemoryRouter><OverviewPage /></MemoryRouter>)
  const rows = within(await screen.findByRole('table')).getAllByRole('row').slice(1)
  expect(rows.map((row) => row.querySelector('strong')?.textContent)).toEqual(['Urgent Borrower', 'Later Borrower'])
  expect(screen.getByText('overdue payment to follow up')).toBeInTheDocument()
})

it('overview recovers from a failed load', async () => {
  mocks.getSummary.mockRejectedValueOnce(new Error('Server asleep'))
  render(<MemoryRouter><OverviewPage /></MemoryRouter>)
  expect(await screen.findByText('Server asleep')).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Retry' }))
  expect(await screen.findByRole('table')).toBeInTheDocument()
})

it('due queue filters by window and creates drafts once', async () => {
  mocks.createDrafts.mockResolvedValue({ new_reminders: 1, skipped_duplicates: 1 })
  const user = userEvent.setup()
  render(<MemoryRouter><DueQueuePage /></MemoryRouter>)
  await screen.findByText('Ayesha Khan')
  await user.click(screen.getByRole('button', { name: /^Due today/ }))
  expect(screen.queryByText('Ayesha Khan')).not.toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Create drafts' }))
  expect(await screen.findByText(/1 new draft created, 1 already existed/)).toBeInTheDocument()
  expect(mocks.createDrafts).toHaveBeenCalledTimes(1)
})

it('due queue gives a read-only member no way to create drafts', async () => {
  mocks.can.mockReturnValue(false)
  render(<MemoryRouter><DueQueuePage /></MemoryRouter>)
  await screen.findByText('Ayesha Khan')
  expect(screen.queryByRole('button', { name: 'Create drafts' })).not.toBeInTheDocument()
})

it('settings lets only an owner invite another owner, and shows the link', async () => {
  mocks.getConnections.mockResolvedValue({
    can_change: true,
    can_store_keys: true,
    storage_warning: false,
    ai_providers: [{ key: 'openai', label: 'OpenAI', model: 'gpt-6-luna' }],
    ai: { own: null, built_in: true },
    whatsapp: { own: null, built_in: false, webhook: null },
  })
  mocks.listMembers.mockResolvedValue({ members: [] })
  mocks.can.mockImplementation((permission: string) => permission !== 'owner')
  mocks.createInvitation.mockResolvedValue({ email: 'new@example.test', invite_token: 'code-123', expires_at: '2027-01-01' })
  const user = userEvent.setup()
  render(<MemoryRouter><SettingsPage /></MemoryRouter>)
  const role = await screen.findByRole('combobox', { name: 'Role' })
  expect(within(role).queryByRole('option', { name: 'Owner' })).not.toBeInTheDocument()
  await user.type(screen.getByLabelText('Email to invite'), 'new@example.test')
  await user.click(screen.getByRole('button', { name: 'Create invitation' }))
  expect(await screen.findByText(`${window.location.origin}/onboarding#invite=code-123`)).toBeInTheDocument()
})

it('settings turns automatic reminders on only after the warning is ticked', async () => {
  mocks.can.mockReturnValue(true)
  mocks.getConnections.mockResolvedValue({
    can_change: true,
    can_store_keys: true,
    storage_warning: false,
    auto_reminders: { enabled: false, days_before: 2 },
    ai_providers: [{ key: 'openai', label: 'OpenAI', model: 'gpt-6-luna' }],
    ai: { own: null, built_in: true },
    whatsapp: { own: null, built_in: true, webhook: null },
  })
  mocks.listMembers.mockResolvedValue({ members: [] })
  mocks.updateWorkspace.mockResolvedValue({})
  render(<MemoryRouter><SettingsPage /></MemoryRouter>)

  const on = await screen.findByRole('button', { name: 'Turn on' })
  expect((on as HTMLButtonElement).disabled).toBe(true)
  await userEvent.click(screen.getByRole('checkbox', { name: /without anyone checking/ }))
  await userEvent.click(on)

  expect(mocks.updateWorkspace).toHaveBeenCalledWith(auth.config, 'cmp_1', {
    settings: { auto_reminders: { enabled: true, days_before: 2 } },
  })
  expect(await screen.findByRole('button', { name: 'Turn off' })).toBeTruthy()
})
