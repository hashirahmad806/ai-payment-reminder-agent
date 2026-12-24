import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { AgentMessage, AgentStreamEvent } from '../../types/workspace'
import { AgentPage } from './AgentPage'

const mocks = vi.hoisted(() => ({
  listConversations: vi.fn(),
  getConversation: vi.fn(),
  deleteConversation: vi.fn(),
  askAgent: vi.fn(),
  auth: {
    config: { baseUrl: '', apiKey: '', token: 't' },
    activeWorkspace: { id: 'cmp_1', name: 'Demo Finance', currency: 'PKR' },
  },
}))
vi.mock('../../lib/workspaceApi', () => ({ workspaceApi: mocks }))
vi.mock('../../state/AuthContext', () => ({ useAuth: () => mocks.auth }))

const conversation = { id: 'cnv_1', title: 'Who is late?', updated_at: '2026-12-24T10:00:00Z' }
const message = (id: number, role: AgentMessage['role'], content: string, extra: Partial<AgentMessage> = {}): AgentMessage => ({
  id, role, content, status: 'done', steps: [], references: [], ...extra,
})

const open = () => render(<MemoryRouter initialEntries={['/app/agent']}><AgentPage /></MemoryRouter>)

beforeEach(() => {
  vi.clearAllMocks()
  sessionStorage.clear()
  document.documentElement.dataset.motion = 'reduced'
  mocks.listConversations.mockResolvedValue({ conversations: [] })
  mocks.getConversation.mockResolvedValue({ conversation, messages: [] })
})

describe('AgentPage', () => {
  it('opens the latest saved chat, so a refresh loses nothing', async () => {
    mocks.listConversations.mockResolvedValue({ conversations: [conversation] })
    mocks.getConversation.mockResolvedValue({
      conversation,
      messages: [
        message(1, 'user', 'Who is late?'),
        message(2, 'assistant', 'One borrower is late.', {
          steps: [{ label: 'Looking through the loans' }],
          references: [{
            customer_id: 'C1', name: 'Ayesha Khan', amount: 45000, currency: 'PKR',
            due_date: '2026-12-20', status: 'overdue', pending_reminder_id: 7,
          }],
        }),
      ],
    })
    open()
    expect(await screen.findByText('One borrower is late.')).toBeInTheDocument()
    expect(screen.getByText('Looking through the loans')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Review draft/ })).toHaveAttribute('href', '/app/reminders?reminder=7')
  })

  it('shows the answer as it streams in', async () => {
    mocks.askAgent.mockImplementation(async (_c, _w, _p, onEvent: (event: AgentStreamEvent) => void) => {
      onEvent({ type: 'start', conversation, question: message(1, 'user', 'Who is late?'), answer: message(2, 'assistant', '', { status: 'working' }) })
      onEvent({ type: 'step', id: 'a', label: 'Looking through the loans', done: true })
      onEvent({ type: 'token', text: 'Nobody ' })
      onEvent({ type: 'token', text: 'is late.' })
      onEvent({ type: 'done', message: message(2, 'assistant', 'Nobody is late.') })
    })
    const user = userEvent.setup()
    open()
    await user.type(screen.getByLabelText('Ask the agent'), 'Who is late?{Enter}')
    expect(await screen.findByText('Nobody is late.')).toBeInTheDocument()
    expect(mocks.askAgent.mock.calls[0][2]).toEqual({ question: 'Who is late?' })
  })

  it('keeps the question when the agent cannot be reached', async () => {
    mocks.askAgent.mockRejectedValue(new Error('No AI key is set.'))
    const user = userEvent.setup()
    open()
    await user.type(screen.getByLabelText('Ask the agent'), 'Who is late?{Enter}')
    expect(await screen.findByRole('alert')).toHaveTextContent('No AI key is set.')
    expect(screen.getByLabelText('Ask the agent')).toHaveValue('Who is late?')
  })

  it('keeps what was typed but not sent', async () => {
    const user = userEvent.setup()
    const first = open()
    await user.type(screen.getByLabelText('Ask the agent'), 'half a question')
    first.unmount()
    open()
    expect(screen.getByLabelText('Ask the agent')).toHaveValue('half a question')
  })

  it('asks before deleting a chat', async () => {
    mocks.listConversations.mockResolvedValue({ conversations: [conversation] })
    mocks.deleteConversation.mockResolvedValue({})
    const user = userEvent.setup()
    open()
    await user.click(await screen.findByRole('button', { name: 'Delete chat: Who is late?' }))
    expect(mocks.deleteConversation).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Delete?' }))
    expect(mocks.deleteConversation).toHaveBeenCalledWith(mocks.auth.config, 'cmp_1', 'cnv_1')
  })
})
