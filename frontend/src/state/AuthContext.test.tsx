import { act, renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { AuthResponse, WorkspaceSummary } from '../types/workspace'
import { ApiError } from '../lib/api'
import { AuthProvider, useAuth } from './AuthContext'

const mocks = vi.hoisted(() => ({
  me: vi.fn(),
  login: vi.fn(),
  register: vi.fn(),
  google: vi.fn(),
  logout: vi.fn(),
  acceptInvitation: vi.fn(),
}))

const session = vi.hoisted(() => ({ end: (_token: string) => {} }))

vi.mock('../lib/workspaceApi', () => ({
  onSessionEnded: (callback: (token: string) => void) => {
    session.end = callback
    return () => {}
  },
  workspaceApi: {
    me: mocks.me,
    login: mocks.login,
    register: mocks.register,
    google: mocks.google,
    logout: mocks.logout,
    acceptInvitation: mocks.acceptInvitation,
  },
}))

const viewerWorkspace: WorkspaceSummary = {
  id: 'viewer-company',
  name: 'Viewer Cooperative',
  slug: 'viewer-cooperative',
  lending_type: 'microfinance',
  currency: 'PKR',
  role: 'viewer',
  onboarding_complete: true,
  ai_provider: null,
  whatsapp_provider: null,
}

const operatorWorkspace: WorkspaceSummary = {
  id: 'operator-company',
  name: 'Operator Traders',
  slug: 'operator-traders',
  lending_type: 'trade_credit',
  currency: 'PKR',
  role: 'operator',
  onboarding_complete: true,
  ai_provider: 'gemini',
  whatsapp_provider: 'meta',
}

const authResponse: AuthResponse = {
  token: 'session-token',
  user: { id: 'user-1', email: 'ops@example.test', full_name: 'Ops User' },
  workspaces: [viewerWorkspace, operatorWorkspace],
}

function Wrapper({ children }: { children: ReactNode }) {
  return <AuthProvider>{children}</AuthProvider>
}

describe('AuthContext', () => {
  beforeEach(() => {
    window.sessionStorage.clear()
    window.localStorage.clear()
    mocks.me.mockReset()
    mocks.login.mockReset()
    mocks.register.mockReset()
    mocks.google.mockReset()
    mocks.logout.mockReset()
    mocks.acceptInvitation.mockReset()
  })

  it('restores the active workspace and enforces role permissions', async () => {
    window.sessionStorage.setItem('paypulse.sessionToken', 'session-token')
    window.localStorage.setItem('paypulse.activeWorkspaceId', 'viewer-company')
    mocks.me.mockResolvedValue(authResponse)

    const { result } = renderHook(() => useAuth(), { wrapper: Wrapper })

    await waitFor(() => expect(result.current.bootstrapping).toBe(false))
    expect(mocks.me).toHaveBeenCalledWith(expect.objectContaining({ token: 'session-token' }))
    expect(result.current.activeWorkspace?.id).toBe('viewer-company')
    expect(result.current.can('read')).toBe(true)
    expect(result.current.can('write')).toBe(false)
    expect(result.current.can('admin')).toBe(false)

    act(() => result.current.setActiveWorkspaceId('operator-company'))
    expect(result.current.can('write')).toBe(true)
    expect(result.current.can('admin')).toBe(false)
    expect(window.localStorage.getItem('paypulse.activeWorkspaceId')).toBe('operator-company')
  })

  it('keeps the stored token when session lookup returns no token', async () => {
    window.sessionStorage.setItem('paypulse.sessionToken', 'session-token')
    mocks.me.mockResolvedValue({ user: authResponse.user, workspaces: authResponse.workspaces })

    const { result } = renderHook(() => useAuth(), { wrapper: Wrapper })

    await waitFor(() => expect(result.current.bootstrapping).toBe(false))
    expect(result.current.token).toBe('session-token')
    expect(window.sessionStorage.getItem('paypulse.sessionToken')).toBe('session-token')
  })

  it('logs in with real credentials and applies the returned session', async () => {
    mocks.login.mockResolvedValue(authResponse)

    const { result } = renderHook(() => useAuth(), { wrapper: Wrapper })
    await waitFor(() => expect(result.current.bootstrapping).toBe(false))

    await act(async () => {
      await result.current.login('ops@example.test', 'correct-password')
    })

    expect(mocks.login).toHaveBeenCalledWith(
      expect.objectContaining({ baseUrl: expect.any(String) }),
      { email: 'ops@example.test', password: 'correct-password' },
    )
    expect(result.current.user?.email).toBe('ops@example.test')
    expect(window.sessionStorage.getItem('paypulse.sessionToken')).toBe('session-token')
  })

  it('revokes the backend session and clears local auth state on logout', async () => {
    window.sessionStorage.setItem('paypulse.sessionToken', 'session-token')
    mocks.me.mockResolvedValue(authResponse)
    mocks.logout.mockResolvedValue({ success: true })

    const { result } = renderHook(() => useAuth(), { wrapper: Wrapper })
    await waitFor(() => expect(result.current.bootstrapping).toBe(false))

    await act(async () => {
      await result.current.logout()
    })

    expect(mocks.logout).toHaveBeenCalledWith(expect.objectContaining({ token: 'session-token' }))
    expect(result.current.token).toBeNull()
    expect(result.current.workspaces).toEqual([])
    expect(window.sessionStorage.getItem('paypulse.sessionToken')).toBeNull()
  })

  it('signs out when the server says the session has expired', async () => {
    window.sessionStorage.setItem('paypulse.sessionToken', 'expired-token')
    mocks.me.mockRejectedValue(new ApiError(401, 'Invalid or expired session token.'))

    const { result } = renderHook(() => useAuth(), { wrapper: Wrapper })

    await waitFor(() => expect(result.current.bootstrapping).toBe(false))
    expect(result.current.token).toBeNull()
    expect(result.current.error).toMatch(/session has ended/)
    expect(window.sessionStorage.getItem('paypulse.sessionToken')).toBeNull()
  })

  it.each([
    ['the server cannot be reached', new ApiError(0, 'No connection')],
    ['the server fails', new ApiError(503, 'Unavailable')],
    ['the access key is wrong', new ApiError(401, 'Invalid or missing X-API-Key header.')],
  ])('stays signed in when %s, then recovers', async (_reason, failure) => {
    window.sessionStorage.setItem('paypulse.sessionToken', 'session-token')
    mocks.me.mockRejectedValueOnce(failure).mockResolvedValue(authResponse)

    const { result } = renderHook(() => useAuth(), { wrapper: Wrapper })
    await waitFor(() => expect(result.current.error).toBe(failure.detail))
    expect(result.current.token).toBe('session-token')
    expect(window.sessionStorage.getItem('paypulse.sessionToken')).toBe('session-token')

    await act(() => result.current.refresh())
    expect(result.current.user?.email).toBe('ops@example.test')
    expect(result.current.error).toBeNull()
  })

  it('ends the session mid-work only for the token in use', async () => {
    window.sessionStorage.setItem('paypulse.sessionToken', 'session-token')
    mocks.me.mockResolvedValue(authResponse)
    const { result } = renderHook(() => useAuth(), { wrapper: Wrapper })
    await waitFor(() => expect(result.current.user).not.toBeNull())

    act(() => session.end('an-older-token'))
    expect(result.current.token).toBe('session-token')
    act(() => session.end('session-token'))
    expect(result.current.token).toBeNull()
  })
})
