import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { expect, it, vi } from 'vitest'
import { PublicLayout } from './PublicLayout'

vi.mock('../state/AuthContext', () => ({
  useAuth: () => ({ token: null, user: null, status: 'anonymous', workspaces: [], activeWorkspace: null }),
}))

it('keeps focus inside the open menu and gives it back on Escape', async () => {
  const user = userEvent.setup()
  render(
    <MemoryRouter>
      <Routes><Route element={<PublicLayout />}><Route index element={<p>Page</p>} /></Route></Routes>
    </MemoryRouter>,
  )
  const opener = screen.getByRole('button', { name: /menu/i })
  await user.click(opener)
  const dialog = await screen.findByRole('dialog')
  await waitFor(() => expect(dialog).toContainElement(document.activeElement as HTMLElement))
  const stops = dialog.querySelectorAll('a[href], button').length
  expect(stops).toBeGreaterThan(3)
  for (let step = 0; step <= stops; step += 1) {
    await user.tab()
    expect(dialog).toContainElement(document.activeElement as HTMLElement)
  }
  await user.keyboard('{Escape}')
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  expect(screen.getByRole('button', { name: /menu/i })).toHaveFocus()
})
