import { render, screen } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import { ErrorBoundary } from './ErrorBoundary'

function Broken({ message }: { message: string }): never {
  throw new Error(message)
}

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

it('shows a way forward instead of a blank page, and recovers on another page', () => {
  const { rerender } = render(<ErrorBoundary resetKey="/a"><Broken message="boom" /></ErrorBoundary>)
  expect(screen.getByRole('alert')).toHaveTextContent('This page stopped working')
  expect(screen.getByRole('button', { name: 'Reload page' })).toBeInTheDocument()

  rerender(<ErrorBoundary resetKey="/b"><p>Working page</p></ErrorBoundary>)
  expect(screen.getByText('Working page')).toBeInTheDocument()
})

it('explains a page that could not be downloaded', () => {
  render(<ErrorBoundary resetKey="/a"><Broken message="Failed to fetch dynamically imported module: /x.js" /></ErrorBoundary>)
  expect(screen.getByRole('alert')).toHaveTextContent('There may be a newer version')
})
