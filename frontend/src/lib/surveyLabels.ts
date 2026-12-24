import type { SurveyAnswer, SurveyAttention, WorkspaceSurvey } from '../types/workspace'

export const ANSWER_LABEL: Record<SurveyAnswer, string> = {
  already_paid: 'Says they have paid',
  will_pay_soon: 'Will pay soon',
  needs_more_time: 'Needs more time',
  amount_problem: 'Problem with the amount',
}

export const ATTENTION_TEXT: Record<SurveyAttention, string> = {
  already_paid: 'Check that the money arrived. The payment has not been changed.',
  needs_more_time: 'Decide whether to give this borrower more time.',
  amount_problem: 'The borrower disagrees with the amount. Contact them to check it.',
  promise_missed: 'The date they promised has passed and the payment is still open.',
  unclear_reply: 'PayPulse could not read this reply for certain. Please read it yourself.',
  followup_failed: 'The question about a payment date could not be sent. Ask them directly.',
}

/** Badge colour (as a shared status name) and wording for a survey. */
export function surveyBadge(survey: WorkspaceSurvey): { status: string; label: string } {
  switch (survey.status) {
    case 'pending':
      return { status: 'pending', label: 'To review' }
    case 'approved':
      return { status: 'approved', label: 'Ready to send' }
    case 'rejected':
      return { status: 'rejected', label: 'Rejected' }
    case 'sending':
      return { status: 'accepted', label: 'Sending' }
    case 'sent':
      return { status: 'sent', label: 'Waiting for reply' }
    case 'date_requested':
      return { status: 'sent', label: 'Waiting for a date' }
    case 'needs_review':
      return { status: survey.handled ? 'rejected' : 'due_today', label: 'Unclear reply' }
    case 'opted_out':
      return { status: 'rejected', label: 'Opted out' }
    case 'failed':
      return { status: 'failed', label: 'Failed' }
    case 'answered':
      return {
        status: survey.attention ? 'due_today' : 'approved',
        label: survey.answer ? ANSWER_LABEL[survey.answer] : 'Answered',
      }
  }
}
