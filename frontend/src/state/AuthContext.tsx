import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { ApiError, loadConnectionSettings, saveConnectionSettings } from '../lib/api'
import { sessionStore } from '../lib/session'
import { onSessionEnded, workspaceApi, type WorkspaceApiConfig } from '../lib/workspaceApi'
import type {
  AuthResponse,
  AuthUser,
  WorkspaceRole,
  WorkspaceSummary,
} from '../types/workspace'

type Permission = 'read' | 'write' | 'admin' | 'owner'

interface AuthContextValue {
  token: string | null
  user: AuthUser | null
  workspaces: WorkspaceSummary[]
  activeWorkspace: WorkspaceSummary | null
  activeWorkspaceId: string | null
  bootstrapping: boolean
  error: string | null
  config: WorkspaceApiConfig
  setAccessKey: (apiKey: string) => void
  setActiveWorkspaceId: (id: string) => void
  refresh: () => Promise<void>
  login: (email: string, password: string) => Promise<void>
  register: (payload: {
    email: string
    password: string
    full_name: string
    company_name: string
    lending_type?: string
    currency?: string
    whatsapp_provider?: string
    ai_provider?: string
  }) => Promise<void>
  google: (idToken: string, inviteToken?: string) => Promise<void>
  logout: () => Promise<void>
  acceptInvitation: (inviteToken: string) => Promise<void>
  can: (permission: Permission) => boolean
}

const AuthContext = createContext<AuthContextValue | null>(null)

const ROLE_RANK: Record<WorkspaceRole, number> = {
  viewer: 1,
  operator: 2,
  admin: 3,
  owner: 4,
}

const PERMISSION_RANK: Record<Permission, number> = {
  read: 1,
  write: 2,
  admin: 3,
  owner: 4,
}

const SESSION_ENDED = 'Your session has ended. Sign in again to continue.'

function messageFromError(error: unknown): string {
  if (error instanceof ApiError) return error.detail
  if (error instanceof Error) return error.message
  return 'Something went wrong. Please try again.'
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [baseSettings, setBaseSettings] = useState(() => loadConnectionSettings())
  const [token, setToken] = useState<string | null>(() => sessionStore.getToken())
  const [user, setUser] = useState<AuthUser | null>(null)
  const [workspaces, setWorkspaces] = useState<WorkspaceSummary[]>([])
  const [activeWorkspaceId, setActiveWorkspaceIdState] = useState<string | null>(() =>
    sessionStore.getWorkspaceId(),
  )
  const [bootstrapping, setBootstrapping] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const config = useMemo<WorkspaceApiConfig>(
    () => ({ ...baseSettings, token }),
    [baseSettings, token],
  )

  const applyAuth = useCallback((response: AuthResponse) => {
    sessionStore.setToken(response.token)
    setToken(response.token)
    setUser(response.user)
    setWorkspaces(response.workspaces)
    setError(null)
    const storedId = sessionStore.getWorkspaceId()
    const preferred = response.workspaces.some((item) => item.id === storedId)
      ? storedId
      : (response.workspaces[0]?.id ?? null)
    if (preferred) {
      sessionStore.setWorkspaceId(preferred)
      setActiveWorkspaceIdState(preferred)
    } else {
      sessionStore.clearWorkspaceId()
      setActiveWorkspaceIdState(null)
    }
  }, [])

  const endSession = useCallback((reason: string | null) => {
    sessionStore.clearToken()
    setToken(null)
    setUser(null)
    setWorkspaces([])
    setActiveWorkspaceIdState(null)
    setError(reason)
  }, [])

  const refresh = useCallback(async () => {
    const storedToken = sessionStore.getToken()
    if (!storedToken) {
      setBootstrapping(false)
      return
    }
    try {
      const response = await workspaceApi.me({ ...baseSettings, token: storedToken })
      applyAuth({ ...response, token: storedToken })
    } catch (caught) {
      // Only the server can end a session. A slow or unreachable server must not sign anyone out.
      if (caught instanceof ApiError && caught.status === 401 && !caught.detail.includes('X-API-Key')) {
        endSession(SESSION_ENDED)
      } else {
        setError(messageFromError(caught))
      }
    } finally {
      setBootstrapping(false)
    }
  }, [applyAuth, baseSettings, endSession])

  useEffect(
    () =>
      onSessionEnded((rejected) => {
        if (rejected === sessionStore.getToken()) endSession(SESSION_ENDED)
      }),
    [endSession],
  )

  useEffect(() => {
    void refresh()
  }, [refresh])

  const setAccessKey = useCallback((apiKey: string) => {
    setBaseSettings((current) => saveConnectionSettings({ ...current, apiKey }))
  }, [])

  const setActiveWorkspaceId = useCallback((id: string) => {
    sessionStore.setWorkspaceId(id)
    setActiveWorkspaceIdState(id)
  }, [])

  const login = useCallback(
    async (email: string, password: string) => {
      setError(null)
      const response = await workspaceApi.login(baseSettings, { email, password })
      applyAuth(response)
    },
    [applyAuth, baseSettings],
  )

  const register = useCallback(
    async (payload: {
      email: string
      password: string
      full_name: string
      company_name: string
      lending_type?: string
      currency?: string
      whatsapp_provider?: string
      ai_provider?: string
    }) => {
      setError(null)
      const response = await workspaceApi.register(baseSettings, payload)
      applyAuth(response)
    },
    [applyAuth, baseSettings],
  )

  const google = useCallback(
    async (idToken: string, inviteToken?: string) => {
      setError(null)
      const response = await workspaceApi.google(baseSettings, {
        id_token: idToken,
        invite_token: inviteToken,
      })
      applyAuth(response)
    },
    [applyAuth, baseSettings],
  )

  const logout = useCallback(async () => {
    try {
      if (token) await workspaceApi.logout({ ...baseSettings, token }).catch(() => undefined)
    } finally {
      sessionStore.clearWorkspaceId()
      endSession(null)
    }
  }, [baseSettings, endSession, token])

  const acceptInvitation = useCallback(
    async (inviteToken: string) => {
      const response = await workspaceApi.acceptInvitation(config, inviteToken)
      await refresh()
      const id = response.workspace?.id
      if (id) setActiveWorkspaceId(id)
    },
    [config, refresh, setActiveWorkspaceId],
  )

  const activeWorkspace = useMemo(
    () => workspaces.find((workspace) => workspace.id === activeWorkspaceId) ?? null,
    [activeWorkspaceId, workspaces],
  )

  const can = useCallback(
    (permission: Permission) => {
      if (!activeWorkspace) return false
      return ROLE_RANK[activeWorkspace.role] >= PERMISSION_RANK[permission]
    },
    [activeWorkspace],
  )

  const value = useMemo<AuthContextValue>(
    () => ({
      token,
      user,
      workspaces,
      activeWorkspace,
      activeWorkspaceId,
      bootstrapping,
      error,
      config,
      setAccessKey,
      setActiveWorkspaceId,
      refresh,
      login,
      register,
      google,
      logout,
      acceptInvitation,
      can,
    }),
    [
      token,
      user,
      workspaces,
      activeWorkspace,
      activeWorkspaceId,
      bootstrapping,
      error,
      config,
      setAccessKey,
      setActiveWorkspaceId,
      refresh,
      login,
      register,
      google,
      logout,
      acceptInvitation,
      can,
    ],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used inside AuthProvider')
  return context
}
