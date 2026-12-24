const TOKEN_KEY = 'paypulse.sessionToken'
const WORKSPACE_KEY = 'paypulse.activeWorkspaceId'

export const sessionStore = {
  getToken(): string | null {
    try {
      return window.sessionStorage.getItem(TOKEN_KEY)
    } catch {
      return null
    }
  },
  setToken(token: string): void {
    try {
      window.sessionStorage.setItem(TOKEN_KEY, token)
    } catch {
      // Storage may be blocked; the in-memory auth state still works for this tab.
    }
  },
  clearToken(): void {
    try {
      window.sessionStorage.removeItem(TOKEN_KEY)
    } catch {
      // Ignore restricted storage contexts.
    }
  },
  getWorkspaceId(): string | null {
    try {
      return window.localStorage.getItem(WORKSPACE_KEY)
    } catch {
      return null
    }
  },
  setWorkspaceId(id: string): void {
    try {
      window.localStorage.setItem(WORKSPACE_KEY, id)
    } catch {
      // Ignore restricted storage contexts.
    }
  },
  clearWorkspaceId(): void {
    try {
      window.localStorage.removeItem(WORKSPACE_KEY)
    } catch {
      // Ignore restricted storage contexts.
    }
  },
}
