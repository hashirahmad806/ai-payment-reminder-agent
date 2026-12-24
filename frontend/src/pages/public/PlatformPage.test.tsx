import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { expect, it } from 'vitest'
import { PlatformPage } from './PlatformPage'

it('explains each workflow stage when it is chosen, in plain words', async () => {
  const user = userEvent.setup()
  const { container } = render(<MemoryRouter><PlatformPage /></MemoryRouter>)
  for (const button of screen.getAllByRole('button')) {
    await user.click(button)
    expect(container.textContent).not.toMatch(/[a-z]+_[a-z]+/)
  }
  await user.click(screen.getByRole('button', { name: /Human approval/ }))
  expect(screen.getByText(/refuses anything a person has not approved/)).toBeInTheDocument()
})
