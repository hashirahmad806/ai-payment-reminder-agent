import { act, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, expect, it, vi } from 'vitest'
import { LoginPage } from './LoginPage'

const mocks = vi.hoisted(() => ({ getProviders: vi.fn(), auth: { login: vi.fn(), google: vi.fn(), acceptInvitation: vi.fn(), config: { baseUrl: '', apiKey: '' } } }))
vi.mock('../../state/AuthContext', () => ({ useAuth: () => mocks.auth }))
vi.mock('../../lib/workspaceApi', () => ({ workspaceApi: { getProviders: mocks.getProviders } }))

const show = () => render(<MemoryRouter><LoginPage /></MemoryRouter>)

beforeEach(() => mocks.getProviders.mockReset())

it('says nothing about Google when it is switched off or cannot be checked', async () => {
  mocks.getProviders.mockResolvedValueOnce({ google: { enabled: false, client_id: null }, password: { enabled: true } })
  const first = show()
  await waitFor(() => expect(mocks.getProviders).toHaveBeenCalled())
  expect(screen.queryByText(/google|continue with|checking sign-in/i)).not.toBeInTheDocument()
  first.unmount()

  mocks.getProviders.mockRejectedValueOnce(new Error('Server asleep'))
  show()
  await waitFor(() => expect(mocks.getProviders).toHaveBeenCalledTimes(2))
  expect(screen.queryByText(/google|continue with|server asleep/i)).not.toBeInTheDocument()
  expect(screen.getByLabelText('Password')).toBeInTheDocument()
})

it('offers Google when it is switched on', async () => {
  mocks.getProviders.mockResolvedValue({ google: { enabled: true, client_id: 'client-1' }, password: { enabled: true } })
  show()
  expect(await screen.findByText('Or continue with')).toBeInTheDocument()
})

it('still lets people sign in when the server gives an incomplete answer', async () => {
  mocks.getProviders.mockResolvedValue({})
  show()
  await act(async () => {})
  expect(screen.getByLabelText('Password')).toBeInTheDocument()
  expect(screen.queryByText('Or continue with')).not.toBeInTheDocument()
})
