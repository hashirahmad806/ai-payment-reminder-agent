import { act, renderHook, waitFor } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { useNavCounts } from './useNavCounts'

const api = vi.hoisted(() => ({ getSummary: vi.fn(), getDue: vi.fn() }))
const change = vi.hoisted(() => ({ notify: () => {} }))
vi.mock('./workspaceApi', () => ({
  workspaceApi: api,
  onWorkspaceChange: (callback: () => void) => {
    change.notify = callback
    return () => {}
  },
}))
const config = { baseUrl: '', apiKey: '', token: 't' }

it('shows counts for the open company and never carries them to another one', async () => {
  api.getSummary.mockResolvedValue({ loans_count: 6, pending_approval_count: 4, survey_attention_count: 2 })
  api.getDue.mockResolvedValue({ eligible_payments: [{ reminder_type: 'overdue' }] })
  const { result, rerender } = renderHook(({ id }) => useNavCounts(config, id, '/app/overview'), { initialProps: { id: 'a' } })
  await waitFor(() => expect(result.current).toEqual({ loans: 6, overdue: 1, approvals: 4, surveys: 2 }))

  api.getSummary.mockResolvedValue({ loans_count: 6, pending_approval_count: 3, survey_attention_count: 2 })
  act(() => change.notify())
  await waitFor(() => expect(result.current?.approvals).toBe(3))

  api.getSummary.mockRejectedValue(new Error('offline'))
  rerender({ id: 'b' })
  expect(result.current).toBeNull()
  await waitFor(() => expect(api.getSummary).toHaveBeenCalledTimes(3))
  expect(result.current).toBeNull()
})
