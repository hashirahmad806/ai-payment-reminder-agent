import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, expect, it, vi } from 'vitest'
import App from './App'

const auth = vi.hoisted(() => ({
  current: {} as Record<string, unknown>,
  signedOut: { token: null, user: null, workspaces: [], activeWorkspace: null, bootstrapping: false, error: null, config: { baseUrl: '', apiKey: '' }, refresh: vi.fn(), logout: vi.fn(), can: () => false },
}))
vi.mock('./state/AuthContext', () => ({ useAuth: () => auth.current }))

const show = (path: string) => render(<MemoryRouter initialEntries={[path]}><App /></MemoryRouter>)

beforeEach(() => {
  auth.current = auth.signedOut
  window.scrollTo = vi.fn()
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{}')))
})

it.each([
  ['/', 'PayPulse: loan payment reminders your team approves'],
  ['/platform', 'How it works · PayPulse'],
  ['/integrations', 'Integrations · PayPulse'],
  ['/customers', 'Customers · PayPulse'],
  ['/login', 'Sign in · PayPulse'],
  ['/onboarding', 'Create workspace · PayPulse'],
  ['/nowhere', 'Page not found · PayPulse'],
])('%s has a title, one main heading, ordered headings and named controls', async (path, title) => {
  const { container } = show(path)
  await screen.findByRole('heading', { level: 1 }, { timeout: 4000 })
  expect(document.title).toBe(title)
  expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)

  const levels = [...container.querySelectorAll('h1,h2,h3,h4')].map((heading) => Number(heading.tagName[1]))
  levels.forEach((level, index) => {
    if (index > 0) expect(level).toBeLessThanOrEqual(levels[index - 1] + 1)
  })
  for (const control of container.querySelectorAll('a[href], button, input, select, textarea')) {
    expect(control, control.outerHTML.slice(0, 160)).toHaveAccessibleName()
  }
})

it('sends a signed-out visitor to sign in', async () => {
  show('/app/reminders')
  await waitFor(() => expect(document.title).toBe('Sign in · PayPulse'))
})

it('keeps a signed-in person signed in while the server is down', async () => {
  const refresh = vi.fn().mockResolvedValue(undefined)
  auth.current = { ...auth.signedOut, token: 't', error: 'No connection.', refresh }
  show('/app/overview')
  expect(await screen.findByRole('heading', { name: 'PayPulse is not responding' })).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
  expect(refresh).toHaveBeenCalled()
})
