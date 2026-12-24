import { beforeEach, describe, expect, it } from 'vitest'
import { sessionStore } from './session'

describe('sessionStore', () => {
  beforeEach(() => {
    window.sessionStorage.clear()
    window.localStorage.clear()
  })

  it('stores auth tokens in session storage only', () => {
    sessionStore.setToken('token-123')
    expect(window.sessionStorage.getItem('paypulse.sessionToken')).toBe('token-123')
    sessionStore.clearToken()
    expect(sessionStore.getToken()).toBeNull()
  })

  it('stores the selected workspace across browser sessions', () => {
    sessionStore.setWorkspaceId('company-9')
    expect(window.localStorage.getItem('paypulse.activeWorkspaceId')).toBe('company-9')
    expect(sessionStore.getWorkspaceId()).toBe('company-9')
    sessionStore.clearWorkspaceId()
    expect(sessionStore.getWorkspaceId()).toBeNull()
  })
})
