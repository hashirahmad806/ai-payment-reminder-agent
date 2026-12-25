import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, it, vi } from 'vitest'
import type { MemberRecord } from '../../types/workspace'
import { TeamCard } from './TeamCard'

const mocks = vi.hoisted(() => ({ removeMember: vi.fn(), cancelInvitation: vi.fn(), createInvitation: vi.fn() }))
vi.mock('../../lib/workspaceApi', () => ({ workspaceApi: mocks }))
vi.mock('../../state/AuthContext', () => ({ useAuth: () => ({ config: {}, user: { id: 'me' }, can: () => true }) }))

const person = (id: string, role: MemberRecord['role']): MemberRecord => ({
  id, email: `${id}@team.test`, full_name: id, role, joined_at: '2026-12-01T00:00:00',
})

beforeEach(() => {
  mocks.removeMember.mockReset().mockResolvedValue({})
  mocks.cancelInvitation.mockReset().mockResolvedValue({})
})

it('asks twice before removing someone, and never offers the creator or yourself', async () => {
  const changed = vi.fn()
  render(<TeamCard workspaceId="w1" members={[person('boss', 'owner'), person('me', 'owner'), person('sam', 'operator')]} invitations={[]} onChange={changed} />)
  expect(screen.queryByRole('button', { name: 'Remove boss@team.test' })).not.toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Remove me@team.test' })).not.toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Remove sam@team.test' }))
  expect(mocks.removeMember).not.toHaveBeenCalled()
  await userEvent.click(screen.getByRole('button', { name: 'Confirm removing sam@team.test' }))
  expect(mocks.removeMember).toHaveBeenCalledWith({}, 'w1', 'sam')
  expect(changed).toHaveBeenCalled()
})

it('shows an expired invitation and lets it be cancelled', async () => {
  const invitation = { id: 'i1', email: 'new@team.test', role: 'viewer' as const, created_at: '2026-12-01T00:00:00', expires_at: '2026-12-08T00:00:00', expired: true }
  render(<TeamCard workspaceId="w1" members={[]} invitations={[invitation]} onChange={vi.fn()} />)
  expect(screen.getByText(/Viewer · Expired/)).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Cancel the invitation for new@team.test' }))
  expect(mocks.cancelInvitation).toHaveBeenCalledWith({}, 'w1', 'i1')
})
