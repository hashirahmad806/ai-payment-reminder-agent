import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { expect, it } from 'vitest'
import { PIPELINE } from '../../components/public/publicData'
import { PlatformPage } from './PlatformPage'

it('tells every workflow stage in plain words, without needing the picture', () => {
  const { container } = render(<MemoryRouter><PlatformPage /></MemoryRouter>)
  for (const stage of PIPELINE) {
    expect(screen.getByRole('heading', { level: 2, name: stage.title })).toBeInTheDocument()
    expect(screen.getByText(stage.rule)).toBeInTheDocument()
  }
  expect(container.textContent).not.toMatch(/[a-z]+_[a-z]+/)
})
