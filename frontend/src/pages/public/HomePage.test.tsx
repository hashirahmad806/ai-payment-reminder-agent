import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { expect, it } from 'vitest'
import { FAQ_ITEMS, SCENARIOS } from '../../components/public/publicData'
import { HomePage } from './HomePage'

function show() {
  return render(<MemoryRouter><HomePage /></MemoryRouter>)
}

it('holds the example message until it is approved, and starts again for each example', async () => {
  const user = userEvent.setup()
  show()
  expect(screen.getByText(SCENARIOS[0].gate)).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Approve and send' }))
  expect(screen.getByText(SCENARIOS[0].done)).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Approved' })).toBeDisabled()

  await user.click(screen.getByRole('button', { name: 'Late-payment survey' }))
  expect(screen.getByText(SCENARIOS[2].message)).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Approve and send' })).toBeEnabled()
})

it('filters the sample ledger and switches company', async () => {
  const user = userEvent.setup()
  show()
  const filters = within(screen.getByRole('group', { name: 'Filter sample payments' }))
  await user.click(filters.getByRole('button', { name: 'Due today' }))
  const table = within(screen.getByRole('region', { name: 'Sample payments' }))
  expect(table.getByText('Bilal Ahmed Raza')).toBeInTheDocument()
  expect(table.queryByText('Tariq Mehmood')).not.toBeInTheDocument()

  await user.click(screen.getByRole('button', { name: 'Safa Instalment Mart' }))
  expect(table.getByText('No sample payments here.')).toBeInTheDocument()
})

it('explains each workflow stage when it is chosen', async () => {
  const user = userEvent.setup()
  show()
  await user.click(screen.getByRole('button', { name: /Human approval/ }))
  expect(screen.getByRole('heading', { name: 'Human approval' })).toBeInTheDocument()
})

it('opens one question at a time', async () => {
  const user = userEvent.setup()
  show()
  const second = screen.getByRole('button', { name: FAQ_ITEMS[1].q })
  await user.click(second)
  expect(second).toHaveAttribute('aria-expanded', 'true')
  expect(screen.getByRole('button', { name: FAQ_ITEMS[0].q })).toHaveAttribute('aria-expanded', 'false')
})

it('links only to sections that exist', () => {
  const { container } = show()
  for (const link of container.querySelectorAll('a[href^="#"]')) {
    expect(container.querySelector(link.getAttribute('href')!)).not.toBeNull()
  }
})
