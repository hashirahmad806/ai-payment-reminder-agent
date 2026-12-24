import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, expect, it, vi } from 'vitest'
import { ImportPage } from './ImportPage'

const mocks = vi.hoisted(() => ({
  readImport: vi.fn(),
  checkImport: vi.fn(),
  saveImport: vi.fn(),
  write: true,
}))
vi.mock('../../lib/workspaceApi', () => ({ workspaceApi: mocks }))
vi.mock('../../state/AuthContext', () => ({
  useAuth: () => ({
    config: { baseUrl: '', apiKey: '', token: 't' },
    can: () => mocks.write,
    activeWorkspace: { id: 'cmp_1', name: 'Demo Finance', currency: 'PKR' },
  }),
}))

const good = {
  full_name: 'Ayesha Khan', phone: '+923005550101', email: '', amount: '45000', due_date: '2027-01-05',
  invoice_number: '', status: '', has_loan: true, known_borrower: false, problems: {},
}
const bad = { ...good, full_name: 'Usman Tariq', phone: '030055501', problems: { phone: 'That number is too short.' } }
const list = new File(['x'], 'loans.xlsx')

beforeEach(() => {
  vi.clearAllMocks()
  mocks.write = true
  mocks.readImport.mockResolvedValue({ source: 'file', notes: ['The City column was not used.'], rows: [good, bad] })
})

const show = () => render(<MemoryRouter><ImportPage /></MemoryRouter>)

it('saves nothing until the rows are fixed and confirmed', async () => {
  mocks.checkImport.mockImplementation(async (_config, _company, rows: (typeof good)[]) => ({
    rows: rows.map((row) => ({ ...good, ...row, problems: row.phone === '030055501' ? bad.problems : {} })),
  }))
  mocks.saveImport.mockResolvedValue({ saved: true, rows: [], borrowers_added: 2, loans_added: 2 })
  const user = userEvent.setup()
  show()

  await user.upload(screen.getByLabelText('Choose file'), list)
  expect(await screen.findByText('The City column was not used.')).toBeInTheDocument()
  expect(screen.getByText('That number is too short.')).toBeInTheDocument()
  expect(mocks.saveImport).not.toHaveBeenCalled()

  const add = screen.getByRole('button', { name: 'Add 2 rows' })
  await user.click(screen.getByRole('checkbox'))
  expect(add).toBeDisabled()

  const phone = screen.getByLabelText('WhatsApp number for Usman Tariq')
  await user.clear(phone)
  await user.type(phone, '03005550104')
  await user.click(screen.getByRole('heading', { name: /Check 2 rows/ }))
  await waitFor(() => expect(screen.queryByText('That number is too short.')).not.toBeInTheDocument())

  expect(add).toBeDisabled()
  await user.click(screen.getByRole('checkbox'))
  await user.click(add)
  expect(await screen.findByRole('heading', { name: 'Added 2 borrowers and 2 loans' })).toBeInTheDocument()
  expect(mocks.saveImport.mock.calls[0][2]).toEqual([
    expect.objectContaining({ full_name: 'Ayesha Khan' }),
    expect.objectContaining({ full_name: 'Usman Tariq', phone: '03005550104' }),
  ])
  expect(mocks.saveImport.mock.calls[0][3]).toBe('file')
})

it('can leave out the rows with problems', async () => {
  mocks.checkImport.mockResolvedValue({ rows: [good] })
  const user = userEvent.setup()
  show()
  await user.upload(screen.getByLabelText('Choose file'), list)
  await user.click(await screen.findByRole('button', { name: 'Leave out 1 row with problems' }))
  expect(screen.queryByText('Usman Tariq')).not.toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Add 1 row' })).toBeDisabled()
  await user.click(screen.getByRole('checkbox'))
  expect(screen.getByRole('button', { name: 'Add 1 row' })).toBeEnabled()
})

it('says what went wrong with a file and lets another be chosen', async () => {
  mocks.readImport.mockRejectedValue(new Error('No borrower list was found in the file.'))
  const user = userEvent.setup()
  show()
  await user.upload(screen.getByLabelText('Choose file'), list)
  expect(await screen.findByRole('alert')).toHaveTextContent('No borrower list was found')
  expect(screen.getByLabelText('Choose file')).toBeEnabled()
})

it('gives read-only members no way to import', () => {
  mocks.write = false
  show()
  expect(screen.getByText('You have read-only access')).toBeInTheDocument()
  expect(screen.queryByLabelText('Choose file')).not.toBeInTheDocument()
})
