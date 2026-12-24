import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, expect, it, vi } from 'vitest'
import type { WorkspaceSurvey } from '../../types/workspace'
import { SurveysPage } from './SurveysPage'

const mocks = vi.hoisted(() => ({
  listSurveys: vi.fn(),
  decideSurvey: vi.fn(),
  sendSurvey: vi.fn(),
  markSurveyHandled: vi.fn(),
  auth: {
    config: { baseUrl: '', apiKey: '', token: 't' },
    can: () => true,
    activeWorkspace: { id: 'cmp_1', name: 'Demo Finance', currency: 'PKR' },
  },
}))
vi.mock('../../lib/workspaceApi', () => ({ workspaceApi: mocks }))
vi.mock('../../state/AuthContext', () => ({ useAuth: () => mocks.auth }))

const survey: WorkspaceSurvey = {
  survey_id: 3,
  customer_id: 'C1',
  customer_name: 'Ayesha Khan',
  phone: '+923005550101',
  payment_id: 'P1',
  invoice_number: 'INV-1',
  amount: 45000,
  currency: 'PKR',
  due_date: '2026-12-15',
  payment_status: 'overdue',
  message: 'Hello Ayesha Khan, what best describes your situation?',
  followup_message: 'What date can you pay?',
  status: 'pending',
  delivery_status: null,
  failure_reason: null,
  sent_at: null,
  answer: null,
  promised_date: null,
  attention: null,
  handled: false,
  replies: [],
}

function show(item: WorkspaceSurvey, problems: string[] = []) {
  mocks.listSurveys.mockResolvedValue({
    surveys: [item],
    readiness: { provider: 'green_api', ready: problems.length === 0, problems },
  })
  render(<MemoryRouter><SurveysPage /></MemoryRouter>)
}

beforeEach(() => {
  mocks.decideSurvey.mockResolvedValue({})
  mocks.markSurveyHandled.mockResolvedValue({})
  mocks.sendSurvey.mockResolvedValue({ dry_run: true, total: 1, sent: 1, failed: 0, errors: [] })
})

it('shows both messages and approves only after confirmation', async () => {
  const user = userEvent.setup()
  show(survey)
  expect(await screen.findByText(survey.message)).toBeInTheDocument()
  expect(screen.getByText(/What date can you pay/)).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Approve' })).toBeDisabled()
  await user.click(screen.getByRole('checkbox'))
  await user.click(screen.getByRole('button', { name: 'Approve' }))
  expect(mocks.decideSurvey).toHaveBeenCalledWith(expect.anything(), 'cmp_1', 3, {
    decision: 'approved',
    reviewer_confirmed: true,
    allow_retry_failed: false,
  })
})

it('tests first and says what setup is missing', async () => {
  const user = userEvent.setup()
  show({ ...survey, status: 'approved' }, ['Set GREEN_API_WEBHOOK_TOKEN'])
  expect(await screen.findByText('Set GREEN_API_WEBHOOK_TOKEN')).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Send this survey' }))
  const dialog = within(screen.getByRole('dialog'))
  expect(dialog.getByRole('button', { name: 'Send live' })).toBeDisabled()
  await user.click(dialog.getByRole('button', { name: 'Test run (sends nothing)' }))
  await waitFor(() => expect(mocks.sendSurvey).toHaveBeenCalledWith(expect.anything(), 'cmp_1', 3, true))
})

it('shows the reply and lets a person mark it handled', async () => {
  const user = userEvent.setup()
  show({
    ...survey,
    status: 'answered',
    answer: 'already_paid',
    attention: 'already_paid',
    replies: [{ text: '1', received_at: '2026-12-24T10:00:00Z' }],
  })
  expect(await screen.findByText(/The payment has not been changed/)).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Mark as handled' }))
  expect(mocks.markSurveyHandled).toHaveBeenCalledWith(expect.anything(), 'cmp_1', 3)
})
