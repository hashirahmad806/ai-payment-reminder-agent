import { useEffect, useState } from 'react'
import type { WorkspaceApiConfig } from './workspaceApi'
import { onWorkspaceChange, workspaceApi } from './workspaceApi'

export interface NavCounts {
  loans: number
  overdue: number
  approvals: number
  surveys: number
}

/** Menu counts, refreshed on every page change and after every saved change. If they cannot load, the menu simply has none. */
export function useNavCounts(config: WorkspaceApiConfig, workspaceId: string | null, page: string): NavCounts | null {
  const [state, setState] = useState<{ workspaceId: string; counts: NavCounts } | null>(null)
  const [version, setVersion] = useState(0)

  useEffect(() => onWorkspaceChange(() => setVersion((value) => value + 1)), [])

  useEffect(() => {
    if (!workspaceId) return
    let active = true
    Promise.all([
      workspaceApi.getSummary(config, workspaceId),
      workspaceApi.getDue(config, workspaceId, 'overdue', 7),
    ]).then(
      ([summary, due]) => {
        if (!active) return
        setState({
          workspaceId,
          counts: {
            loans: summary.loans_count,
            overdue: due.eligible_payments.filter((item) => item.reminder_type === 'overdue').length,
            approvals: summary.pending_approval_count,
            surveys: summary.survey_attention_count ?? 0,
          },
        })
      },
      () => {
        if (active) setState(null)
      },
    )
    return () => {
      active = false
    }
  }, [config, workspaceId, page, version])

  return state?.workspaceId === workspaceId ? state.counts : null
}
