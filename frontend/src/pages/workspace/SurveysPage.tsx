import { ClipboardText, NotePencil, PaperPlaneTilt } from '@phosphor-icons/react'
import { useCallback, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { StatusBadge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { DispatchDialog } from '../../components/workspace/DispatchDialog'
import {
  PageHeader,
  WorkspaceEmptyState,
  WorkspaceErrorState,
  WorkspaceSkeletonRows,
} from '../../components/workspace/WorkspaceStates'
import { formatPhoneDisplay } from '../../lib/formatters'
import { formatWorkspaceDate, formatWorkspaceMoney } from '../../lib/formatWorkspace'
import { ANSWER_LABEL, ATTENTION_TEXT, surveyBadge } from '../../lib/surveyLabels'
import { errorText, useAsyncData } from '../../lib/useAsyncData'
import { workspaceApi } from '../../lib/workspaceApi'
import { useAuth } from '../../state/AuthContext'
import type { WorkspaceSummary, WorkspaceSurvey } from '../../types/workspace'

const FILTERS: { id: string; label: string; match: (survey: WorkspaceSurvey) => boolean }[] = [
  { id: 'attention', label: 'Needs attention', match: (survey) => survey.attention !== null },
  { id: 'review', label: 'To review', match: (survey) => survey.status === 'pending' },
  { id: 'ready', label: 'Ready to send', match: (survey) => survey.status === 'approved' },
  {
    id: 'waiting',
    label: 'Waiting for reply',
    match: (survey) => ['sending', 'sent', 'date_requested'].includes(survey.status),
  },
  { id: 'all', label: 'All', match: () => true },
]

export function SurveysPage() {
  const { activeWorkspace } = useAuth()
  if (!activeWorkspace) return null
  return <SurveysView key={activeWorkspace.id} workspace={activeWorkspace} />
}

function SurveysView({ workspace }: { workspace: WorkspaceSummary }) {
  const { config, can } = useAuth()
  const [params, setParams] = useSearchParams()
  const [filterChoice, setFilterChoice] = useState<string | null>(null)
  const [dispatching, setDispatching] = useState<{ items: WorkspaceSurvey[]; single: boolean } | null>(null)
  const [creating, setCreating] = useState(false)
  const [notice, setNotice] = useState<{ tone: 'success' | 'error'; text: string } | null>(null)

  const load = useCallback(() => workspaceApi.listSurveys(config, workspace.id), [config, workspace.id])
  const { data, error, loading, reload } = useAsyncData(load, 'Unable to load surveys.')

  const surveys = data?.surveys ?? []
  const canWrite = can('write')
  const requestedId = Number(params.get('survey')) || null
  // Open on the first list that has work in it.
  const firstWithWork = FILTERS.find((item) => surveys.some(item.match))?.id ?? 'all'
  const requested = surveys.some((item) => item.survey_id === requestedId)
  const filter = FILTERS.find((item) => item.id === (filterChoice ?? (requested ? 'all' : firstWithWork)))!
  const visible = surveys.filter(filter.match)
  const selected = visible.find((item) => item.survey_id === requestedId) ?? visible[0] ?? null
  const approved = surveys.filter((item) => item.status === 'approved')

  async function createDrafts() {
    setCreating(true)
    setNotice(null)
    try {
      const result = await workspaceApi.createSurveyDrafts(config, workspace.id)
      const parts = [
        result.new_surveys === 0
          ? 'No new late payments to survey.'
          : `${result.new_surveys} new ${result.new_surveys === 1 ? 'survey' : 'surveys'} to review.`,
      ]
      if (result.already_surveyed > 0) parts.push(`${result.already_surveyed} already had one.`)
      if (result.opted_out > 0) parts.push(`${result.opted_out} skipped because the borrower opted out.`)
      setNotice({ tone: 'success', text: parts.join(' ') })
      reload()
    } catch (caught) {
      setNotice({ tone: 'error', text: errorText(caught, 'Surveys could not be created.') })
    } finally {
      setCreating(false)
    }
  }

  const createButton = canWrite ? (
    <Button
      variant="secondary"
      loading={creating}
      icon={<NotePencil size={16} weight="bold" />}
      onClick={() => void createDrafts()}
    >
      Create surveys
    </Button>
  ) : null

  return (
    <>
      <PageHeader
        eyebrow="Late-payment surveys"
        title="Why payments are late"
        description="Ask borrowers with a late payment what is holding it up. They answer on WhatsApp, and their replies never change a payment."
        actions={
          canWrite ? (
            <>
              {createButton}
              <Button
                disabled={approved.length === 0}
                icon={<PaperPlaneTilt size={16} weight="bold" />}
                onClick={() => setDispatching({ items: approved, single: false })}
              >
                {`Send approved (${approved.length})`}
              </Button>
            </>
          ) : null
        }
      />

      {data && !data.readiness.ready ? (
        <div role="status" className="ws-inline-warn mb-4">
          <strong>Live sending is off until setup is finished. Test runs still work.</strong>
          <ul className="mt-1 list-disc pl-4">
            {data.readiness.problems.map((problem) => (
              <li key={problem}>{problem}</li>
            ))}
          </ul>
        </div>
      ) : null}
      {notice ? (
        <p
          role={notice.tone === 'error' ? 'alert' : 'status'}
          className={`mb-4 ${notice.tone === 'error' ? 'ws-inline-error' : 'ws-inline-success'}`}
        >
          {notice.text}
        </p>
      ) : null}

      {error && !data ? (
        <WorkspaceErrorState message={error} onRetry={reload} />
      ) : loading ? (
        <Card>
          <WorkspaceSkeletonRows />
        </Card>
      ) : surveys.length === 0 ? (
        <Card>
          <WorkspaceEmptyState
            icon={<ClipboardText size={22} weight="duotone" />}
            title="No surveys yet"
            description="Create surveys for your late payments. You review each one before anything is sent."
            action={createButton}
          />
        </Card>
      ) : (
        <>
          {error ? <p role="alert" className="ws-inline-error mb-4">{error}</p> : null}
          <div className="ws-tabs" role="group" aria-label="Filter surveys">
            {FILTERS.map((item) => (
              <button
                key={item.id}
                type="button"
                aria-pressed={filter.id === item.id}
                className={`ws-tab ${filter.id === item.id ? 'active' : ''}`}
                onClick={() => setFilterChoice(item.id)}
              >
                {item.label} <span className="ws-mono">{surveys.filter(item.match).length}</span>
              </button>
            ))}
          </div>

          {selected ? (
            <div className="ws-review">
              <ul className="ws-review-list" aria-label="Surveys">
                {visible.map((item) => (
                  <li key={item.survey_id}>
                    <button
                      type="button"
                      aria-current={item.survey_id === selected.survey_id}
                      className="ws-review-item"
                      onClick={() => setParams({ survey: String(item.survey_id) }, { replace: true })}
                    >
                      <span className="flex items-center justify-between gap-3">
                        <strong className="truncate">{item.customer_name}</strong>
                        <span className="ws-mono text-sm font-semibold whitespace-nowrap">
                          {formatWorkspaceMoney(item.amount, item.currency)}
                        </span>
                      </span>
                      <span className="mt-1.5 flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs text-[var(--color-ink-muted)]">
                          Due {formatWorkspaceDate(item.due_date)}
                        </span>
                        <StatusBadge {...surveyBadge(item)} />
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
              <SurveyPanel
                key={`${selected.survey_id}-${selected.status}-${selected.handled}`}
                survey={selected}
                workspace={workspace}
                canWrite={canWrite}
                onChanged={reload}
                onSend={() => setDispatching({ items: [selected], single: true })}
              />
            </div>
          ) : (
            <Card>
              <WorkspaceEmptyState
                icon={<ClipboardText size={22} weight="duotone" />}
                title="Nothing here"
                description="Choose another list to see the rest of your surveys."
              />
            </Card>
          )}
        </>
      )}

      {dispatching ? (
        <DispatchDialog
          items={dispatching.items.map((item) => ({
            id: item.survey_id,
            name: item.customer_name,
            phone: item.phone,
          }))}
          send={(id, dryRun) => workspaceApi.sendSurvey(config, workspace.id, id, dryRun)}
          sentHint="Replies will appear on this page. Reload it to see new ones."
          single={dispatching.single}
          onClose={() => setDispatching(null)}
          onSent={reload}
        />
      ) : null}
    </>
  )
}

interface SurveyPanelProps {
  survey: WorkspaceSurvey
  workspace: WorkspaceSummary
  canWrite: boolean
  onChanged: () => void
  onSend: () => void
}

function SurveyPanel({ survey, workspace, canWrite, onChanged, onSend }: SurveyPanelProps) {
  const { config } = useAuth()
  const [confirmed, setConfirmed] = useState(false)
  const [busy, setBusy] = useState<'approved' | 'rejected' | 'handled' | null>(null)
  const [error, setError] = useState<string | null>(null)

  const isRetry = survey.status === 'failed'
  const canDecide = ['pending', 'rejected', 'failed'].includes(survey.status)

  async function run(action: 'approved' | 'rejected' | 'handled') {
    setBusy(action)
    setError(null)
    try {
      if (action === 'handled') {
        await workspaceApi.markSurveyHandled(config, workspace.id, survey.survey_id)
      } else {
        await workspaceApi.decideSurvey(config, workspace.id, survey.survey_id, {
          decision: action,
          reviewer_confirmed: confirmed,
          allow_retry_failed: isRetry && confirmed,
        })
      }
      onChanged()
    } catch (caught) {
      setError(errorText(caught, 'Your change could not be saved.'))
      setBusy(null)
    }
  }

  return (
    <Card className="ws-review-panel">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold tracking-tight">{survey.customer_name}</h2>
          <p className="ws-mono mt-0.5 text-sm text-[var(--color-ink-muted)]">{formatPhoneDisplay(survey.phone)}</p>
        </div>
        <StatusBadge {...surveyBadge(survey)} />
      </div>

      {survey.attention ? (
        <div className="ws-inline-warn mt-4">
          <p>{ATTENTION_TEXT[survey.attention]}</p>
          {canWrite ? (
            <Button
              size="sm"
              variant="secondary"
              className="mt-2"
              loading={busy === 'handled'}
              disabled={busy !== null}
              onClick={() => void run('handled')}
            >
              Mark as handled
            </Button>
          ) : null}
        </div>
      ) : null}

      <dl className="ws-facts">
        <div>
          <dt>Amount</dt>
          <dd className="ws-mono">{formatWorkspaceMoney(survey.amount, survey.currency)}</dd>
        </div>
        <div>
          <dt>Was due</dt>
          <dd className="ws-mono">{formatWorkspaceDate(survey.due_date)}</dd>
        </div>
        {survey.answer ? (
          <div>
            <dt>Answer</dt>
            <dd>{ANSWER_LABEL[survey.answer]}</dd>
          </div>
        ) : null}
        {survey.promised_date ? (
          <div>
            <dt>Can pay on</dt>
            <dd className="ws-mono">{formatWorkspaceDate(survey.promised_date)}</dd>
          </div>
        ) : null}
      </dl>

      <figure className="ws-phone">
        <figcaption>{survey.replies.length > 0 ? 'Conversation' : 'Survey message'}</figcaption>
        <blockquote className="ws-phone-bubble">{survey.message}</blockquote>
        {survey.replies.map((reply, index) => (
          <div key={reply.received_at + index}>
            <blockquote className="ws-phone-bubble is-reply">{reply.text}</blockquote>
            {index === 0 && ['will_pay_soon', 'needs_more_time'].includes(survey.answer ?? '') &&
            survey.attention !== 'followup_failed' ? (
              <blockquote className="ws-phone-bubble mt-2">{survey.followup_message}</blockquote>
            ) : null}
          </div>
        ))}
      </figure>

      {survey.failure_reason ? <p className="ws-inline-error mt-4">{survey.failure_reason}</p> : null}
      {survey.status === 'sending' ? (
        <p className="ws-inline-warn mt-4">
          If this does not change within a minute, check WhatsApp before contacting this borrower again.
        </p>
      ) : null}
      {error ? <p role="alert" className="ws-inline-error mt-4">{error}</p> : null}

      {canDecide && canWrite ? (
        <div className="mt-5 border-t border-[var(--color-border)] pt-4">
          <p className="mb-3 text-sm text-[var(--color-ink-secondary)]">
            If they answer 2 or 3, PayPulse also asks: “{survey.followup_message}” Approving covers both messages.
          </p>
          <label className="flex items-start gap-2.5 text-sm">
            <input
              type="checkbox"
              className="mt-1"
              checked={confirmed}
              onChange={(event) => setConfirmed(event.target.checked)}
            />
            <span>
              {isRetry
                ? 'I checked why this failed and want to allow another attempt.'
                : 'I checked the borrower, amount and both messages.'}
            </span>
          </label>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button
              disabled={!confirmed || busy !== null}
              loading={busy === 'approved'}
              onClick={() => void run('approved')}
            >
              {isRetry ? 'Approve retry' : 'Approve'}
            </Button>
            {survey.status !== 'rejected' ? (
              <Button
                variant="secondary"
                disabled={!confirmed || busy !== null}
                loading={busy === 'rejected'}
                onClick={() => void run('rejected')}
              >
                Reject
              </Button>
            ) : null}
          </div>
        </div>
      ) : null}
      {survey.status === 'approved' && canWrite ? (
        <div className="mt-5 border-t border-[var(--color-border)] pt-4">
          <Button icon={<PaperPlaneTilt size={16} weight="bold" />} onClick={onSend}>
            Send this survey
          </Button>
        </div>
      ) : null}
      {(canDecide || survey.status === 'approved') && !canWrite ? (
        <p className="mt-4 text-sm text-[var(--color-ink-muted)]">
          You have read-only access. An operator can review this survey.
        </p>
      ) : null}
    </Card>
  )
}
