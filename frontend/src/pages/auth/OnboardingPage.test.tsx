import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, expect, it, vi } from 'vitest'
import { ApiError } from '../../lib/api'
import { OnboardingPage } from './OnboardingPage'

const mocks = vi.hoisted(() => ({ register: vi.fn(), checkActivation: vi.fn(), config: { baseUrl: '', apiKey: '' } }))
vi.mock('../../state/AuthContext', () => ({ useAuth: () => ({ register: mocks.register, config: mocks.config }) }))
vi.mock('../../lib/workspaceApi', () => ({ workspaceApi: { checkActivation: mocks.checkActivation } }))

const next = () => userEvent.click(screen.getByRole('button', { name: 'Continue' }))
const show = (path = '/onboarding') => render(<MemoryRouter initialEntries={[path]}><OnboardingPage /></MemoryRouter>)

async function fillPerson(email?: string) {
  const user = userEvent.setup()
  await user.type(screen.getByLabelText('Full name'), 'Sara Malik')
  if (email) await user.type(screen.getByLabelText('Work email'), email)
  await user.type(screen.getByLabelText('Password'), 'long-password')
  return user
}

beforeEach(() => {
  mocks.register.mockReset().mockResolvedValue(undefined)
  mocks.checkActivation.mockReset().mockResolvedValue({ email: 'sara@client.test', company_name: 'Client Co', has_account: false })
})

it('fills in the email and company from an activation link', async () => {
  show('/onboarding#activate=code-1')
  expect(await screen.findByDisplayValue('sara@client.test')).toBe(screen.getByLabelText('Work email'))
  const user = await fillPerson()
  await next()
  expect(screen.getByLabelText('Company name')).toHaveValue('Client Co')
  await user.click(screen.getByRole('button', { name: 'Create workspace' }))
  const [payload, serverKey] = mocks.register.mock.calls[0]
  expect(payload).toMatchObject({ email: 'sara@client.test', company_name: 'Client Co', activation_code: 'code-1' })
  expect(serverKey).toBeUndefined()
})

it('says so when the link no longer works', async () => {
  mocks.checkActivation.mockRejectedValue(new ApiError(400, 'This activation link has expired or was already used.'))
  show('/onboarding#activate=old')
  expect(await screen.findByRole('alert')).toHaveTextContent('expired or was already used')
})

it('sends someone who already has an account to sign in', async () => {
  mocks.checkActivation.mockResolvedValue({ email: 'sara@client.test', company_name: null, has_account: true })
  show('/onboarding#activate=code-1')
  expect(await screen.findByRole('status')).toHaveTextContent('sara@client.test already has an account')
})

it('asks for a link before creating a company', async () => {
  show()
  await next()
  const link = screen.getByLabelText('Activation link')
  expect(link).toHaveAccessibleDescription(/Paste your activation link/)
  expect(link).toHaveFocus()
  expect(mocks.register).not.toHaveBeenCalled()
})

it('lets a teammate join without naming a company', async () => {
  show('/onboarding#invite=team-1')
  expect(screen.queryByLabelText('Company name')).not.toBeInTheDocument()
  const user = await fillPerson('omar@client.test')
  await user.click(screen.getByRole('button', { name: 'Join workspace' }))
  expect(mocks.register).toHaveBeenCalledWith({
    email: 'omar@client.test', full_name: 'Sara Malik', password: 'long-password', invite_token: 'team-1',
  })
})

it('passes the server key only for the website owner', async () => {
  show()
  await userEvent.click(screen.getByRole('radio', { name: 'Website owner' }))
  expect(screen.getByLabelText('Server key')).toHaveAttribute('type', 'password')
  await userEvent.type(screen.getByLabelText('Server key'), 'the-key')
  await next()
  const user = await fillPerson('me@site.test')
  await next()
  await user.type(screen.getByLabelText('Company name'), 'My Co')
  await user.click(screen.getByRole('button', { name: 'Create workspace' }))
  const [payload, serverKey] = mocks.register.mock.calls[0]
  expect(serverKey).toBe('the-key')
  expect(JSON.stringify(payload)).not.toContain('the-key')
})

it('keeps what was typed when going back, and points at the field that is wrong', async () => {
  show('/onboarding#activate=code-1')
  await screen.findByDisplayValue('sara@client.test')
  const user = userEvent.setup()
  await user.type(screen.getByLabelText('Full name'), 'Sara Malik')
  await user.type(screen.getByLabelText('Password'), 'short')
  await next()
  expect(screen.getByLabelText('Password')).toHaveFocus()
  expect(screen.getByLabelText('Password')).toHaveAccessibleDescription(/at least 8 characters/i)
  await user.type(screen.getByLabelText('Password'), '-but-longer')
  await next()
  expect(screen.getByLabelText('Company name')).toHaveFocus()
  await user.click(screen.getByRole('button', { name: 'Back' }))
  expect(screen.getByLabelText('Full name')).toHaveValue('Sara Malik')
  expect(mocks.register).not.toHaveBeenCalled()
})

it('does not blame the link while the server is asleep', async () => {
  mocks.checkActivation.mockRejectedValue(new ApiError(502, 'Bad Gateway'))
  show('/onboarding#activate=code-1')
  expect(await screen.findByRole('alert')).toHaveTextContent('server is not answering')
  expect(screen.getByLabelText('Full name')).toBeInTheDocument()
})
