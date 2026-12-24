import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { WorkspaceSummary } from '../types/workspace'
import { WorkspacesPage } from './WorkspacesPage'

const mocks = vi.hoisted(() => ({
  user: { id: 'user-1', email: 'ops@example.test', full_name: 'Ops User', is_platform_owner: false },
  workspace: {
    id: 'company-1',
    name: 'Indus Finance',
    slug: 'indus-finance',
    lending_type: 'microfinance',
    currency: 'PKR',
    role: 'owner',
    onboarding_complete: true,
    ai_provider: null,
    whatsapp_provider: null,
  } satisfies WorkspaceSummary,
  setActiveWorkspaceId: vi.fn(),
  refresh: vi.fn(),
  logout: vi.fn(),
  acceptInvitation: vi.fn(),
  createWorkspace: vi.fn(),
  navigate: vi.fn(),
}))

vi.mock('../state/AuthContext', () => ({
  useAuth: () => ({
    token: 'session-token',
    user: mocks.user,
    workspaces: [mocks.workspace],
    activeWorkspace: mocks.workspace,
    activeWorkspaceId: 'company-1',
    bootstrapping: false,
    error: null,
    config: { baseUrl: '/api', apiKey: '', token: 'session-token' },
    setActiveWorkspaceId: mocks.setActiveWorkspaceId,
    refresh: mocks.refresh,
    login: vi.fn(),
    register: vi.fn(),
    google: vi.fn(),
    logout: mocks.logout,
    acceptInvitation: mocks.acceptInvitation,
    can: () => true,
  }),
}))

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom')
  return { ...actual, useNavigate: () => mocks.navigate }
})

vi.mock('../lib/workspaceApi', () => ({
  workspaceApi: { createWorkspace: mocks.createWorkspace },
}))

describe('WorkspacesPage', () => {
  beforeEach(() => {
    mocks.setActiveWorkspaceId.mockReset()
    mocks.refresh.mockReset().mockResolvedValue(undefined)
    mocks.logout.mockReset()
    mocks.acceptInvitation.mockReset().mockResolvedValue(undefined)
    mocks.createWorkspace.mockReset()
    mocks.navigate.mockReset()
  })

  it('lists the authenticated user’s real workspaces', () => {
    render(<WorkspacesPage />)
    expect(screen.getByText('Indus Finance')).toBeInTheDocument()
    expect(screen.getByText('indus-finance')).toBeInTheDocument()
    expect(screen.getByText('Owner')).toBeInTheDocument()
  })

  it('still lists a workspace with no lending type', () => {
    const workspace = mocks.workspace as WorkspaceSummary
    workspace.lending_type = null
    render(<WorkspacesPage />)
    expect(screen.getByText('Indus Finance')).toBeInTheDocument()
    workspace.lending_type = 'microfinance'
  })

  it('creates a workspace through the API and opens it', async () => {
    const user = userEvent.setup()
    mocks.createWorkspace.mockResolvedValue({
      workspace: { ...mocks.workspace, id: 'company-2', name: 'New Finance Co' },
    })

    render(<WorkspacesPage />)
    await user.type(screen.getByLabelText(/Activation link/i), 'https://site.test/onboarding#activate=code-9')
    await user.type(screen.getByLabelText(/Company name/i), 'New Finance Co')
    await user.click(screen.getByRole('button', { name: /Create workspace/i }))

    await waitFor(() =>
      expect(mocks.createWorkspace).toHaveBeenCalledWith(
        expect.objectContaining({ token: 'session-token' }),
        { name: 'New Finance Co', activation_code: 'code-9', lending_type: 'microfinance', currency: 'PKR' },
      ),
    )
    expect(mocks.setActiveWorkspaceId).toHaveBeenCalledWith('company-2')
    expect(mocks.navigate).toHaveBeenCalledWith('/app/overview')
  })

  it('does not ask the website owner for a link', () => {
    mocks.user.is_platform_owner = true
    render(<WorkspacesPage />)
    expect(screen.queryByLabelText(/Activation link/i)).not.toBeInTheDocument()
    mocks.user.is_platform_owner = false
  })

  it('accepts invitations through the authenticated API', async () => {
    const user = userEvent.setup()

    render(<WorkspacesPage />)
    await user.type(screen.getByLabelText(/Invitation link/i), 'invite-123')
    await user.click(screen.getByRole('button', { name: 'Join workspace' }))

    await waitFor(() => expect(mocks.acceptInvitation).toHaveBeenCalledWith('invite-123'))
    expect(mocks.navigate).toHaveBeenCalledWith('/app/overview')
  })
})
