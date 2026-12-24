import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, expect, it, vi } from 'vitest'
import { AgentPage } from './AgentPage'

const mocks = vi.hoisted(() => ({
  chat: vi.fn(),
  auth: {
    config: { baseUrl: '', apiKey: '', token: 't' },
    activeWorkspace: { id: 'cmp_1', name: 'Demo Finance', currency: 'PKR' },
  },
}))
vi.mock('../../lib/workspaceApi', () => ({ workspaceApi: mocks }))
vi.mock('../../state/AuthContext', () => ({ useAuth: () => mocks.auth }))

beforeEach(() => {
  render(<MemoryRouter><AgentPage /></MemoryRouter>)
})

it('keeps the conversation and links to the records it mentions', async () => {
  mocks.chat.mockResolvedValue({
    reply: 'One borrower is overdue.',
    context: { borrowers: 1, payments: 2, reminders: 1, surveys: 0 },
    references: [{
      customer_id: 'C1', name: 'Ayesha Khan', amount: 45000, currency: 'PKR',
      due_date: '2026-12-20', status: 'overdue', pending_reminder_id: 7,
    }],
  })
  const user = userEvent.setup()
  await user.click(screen.getByRole('button', { name: 'Who is overdue, and by how much?' }))
  expect(await screen.findByText('One borrower is overdue.')).toBeInTheDocument()
  expect(screen.getByText(/Read 1 borrower, 2 payments, 1 reminder and 0 surveys/)).toBeInTheDocument()
  expect(screen.getByRole('link', { name: /Review draft/ })).toHaveAttribute('href', '/app/reminders?reminder=7')

  await user.type(screen.getByLabelText('Ask the agent'), 'And next week?{Enter}')
  expect(mocks.chat.mock.calls[1][2].history).toEqual([
    { role: 'user', content: 'Who is overdue, and by how much?' },
    { role: 'assistant', content: 'One borrower is overdue.' },
  ])
})

it('keeps the question when the agent fails', async () => {
  mocks.chat.mockRejectedValue(new Error('No AI key is set.'))
  const user = userEvent.setup()
  await user.type(screen.getByLabelText('Ask the agent'), 'Who is late?{Enter}')
  expect(await screen.findByRole('alert')).toHaveTextContent('No AI key is set.')
  expect(screen.getByLabelText('Ask the agent')).toHaveValue('Who is late?')
})
