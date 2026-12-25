import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, it, vi } from 'vitest'
import type { ActivationLink } from '../types/workspace'
import { ClientsPage } from './ClientsPage'

const link = (over: Partial<ActivationLink>): ActivationLink => ({
  id: 'act-1', email: 'sara@client.test', company_name: 'Client Co', state: 'waiting',
  created_at: '2026-12-24T00:00:00', expires_at: '2027-01-07T00:00:00', used_at: null, ...over,
})
const mocks = vi.hoisted(() => ({
  user: { is_platform_owner: true }, config: {}, list: vi.fn(), create: vi.fn(), cancel: vi.fn(),
  clients: vi.fn(), pay: vi.fn(),
}))
vi.mock('../state/AuthContext', () => ({ useAuth: () => ({ user: mocks.user, config: mocks.config }) }))
vi.mock('../lib/workspaceApi', () => ({
  workspaceApi: {
    listActivationLinks: mocks.list, createActivationLink: mocks.create, cancelActivationLink: mocks.cancel,
    listClients: mocks.clients, recordPayment: mocks.pay, updateClient: vi.fn(),
  },
  onWorkspaceChange: () => () => undefined,
}))

beforeEach(() => {
  mocks.user.is_platform_owner = true
  mocks.list.mockReset().mockResolvedValue({ links: [link({}), link({ id: 'act-2', email: 'b@b.test', company_name: null, state: 'used', used_at: '2026-12-24T00:00:00' })] })
  mocks.create.mockReset().mockResolvedValue({ code: 'secret-1', link: link({}) })
  mocks.cancel.mockReset().mockResolvedValue({ link: link({ state: 'cancelled' }) })
  mocks.clients.mockReset().mockResolvedValue({ clients: [] })
  mocks.pay.mockReset().mockResolvedValue({})
})

it('is closed to everyone but the website owner', () => {
  mocks.user.is_platform_owner = false
  render(<ClientsPage />)
  expect(screen.getByText('Only the website owner can open this page')).toBeInTheDocument()
  expect(mocks.list).not.toHaveBeenCalled()
})

it('creates a link to send to the client', async () => {
  render(<ClientsPage />)
  await userEvent.type(screen.getByLabelText('Client email'), 'sara@client.test')
  await userEvent.click(screen.getByRole('button', { name: 'Create link' }))
  expect(await screen.findByText(`${window.location.origin}/onboarding#activate=secret-1`)).toBeInTheDocument()
  expect(mocks.create).toHaveBeenCalledWith(mocks.config, { email: 'sara@client.test', company_name: undefined })
})

it('cancels only links that are still waiting', async () => {
  render(<ClientsPage />)
  await userEvent.click(await screen.findByRole('button', { name: 'Cancel the link for sara@client.test' }))
  expect(mocks.cancel).toHaveBeenCalledWith(mocks.config, 'act-1')
  expect(screen.queryByRole('button', { name: 'Cancel the link for b@b.test' })).not.toBeInTheDocument()
})

it('records a month paid for a client company', async () => {
  mocks.clients.mockResolvedValue({
    clients: [{
      id: 'cmp-1', name: 'Late Lender', owner_email: 'a@late.test', people: 2, borrowers: 7, joined_at: '2026-11-01T00:00:00',
      state: 'unpaid', blocked: true, monthly_fee: 5000, paid_until: '2026-12-01', stops_on: '2026-12-09',
    }],
  })
  render(<ClientsPage />)
  expect(await screen.findByText('Stopped, unpaid')).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Record 1 month paid' }))
  expect(mocks.pay).toHaveBeenCalledWith(mocks.config, 'cmp-1')
})
