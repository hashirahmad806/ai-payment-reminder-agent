import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { expect, it } from 'vitest'
import { SolutionsPage } from './SolutionsPage'

const show = (path: string) => render(<MemoryRouter initialEntries={[path]}><SolutionsPage /></MemoryRouter>)

it('opens the lending type from the link and updates the example message', async () => {
  const user = userEvent.setup()
  show('/customers?profile=trade')
  expect(screen.getByRole('heading', { name: 'Trade credit' })).toBeInTheDocument()
  expect(screen.getByText(/TRD-552 is due in 5 days/)).toBeInTheDocument()

  await user.click(screen.getByRole('button', { name: 'SME finance' }))
  await user.click(screen.getByRole('button', { name: /3 days late/ }))
  expect(screen.getByText(/SME-3021 is 3 days past due/)).toBeInTheDocument()
})

it('falls back to the first lending type for an unknown link', () => {
  show('/customers?profile=nothing')
  expect(screen.getByRole('heading', { name: 'Microfinance' })).toBeInTheDocument()
})
