import { SUBSCRIPTION_STATE, subscriptionNote } from '../../lib/subscription'
import type { Subscription } from '../../types/workspace'
import { Card } from '../ui/Card'

export function PlanCard({ plan, currency }: { plan: Subscription; currency: string }) {
  return (
    <Card className="ws-overview-panel">
      <div className="flex items-center justify-between gap-2">
        <h2 className="ws-section-title">Subscription</h2>
        <span className="status-pill status-neutral">
          <span className={`h-1.5 w-1.5 rounded-full ${SUBSCRIPTION_STATE[plan.state].dot}`} />
          {SUBSCRIPTION_STATE[plan.state].label}
        </span>
      </div>
      {plan.monthly_fee != null ? (
        <p className="mt-2 text-sm">
          Monthly fee: <span className="font-mono tabular-nums">{currency} {plan.monthly_fee.toLocaleString('en-US')}</span>
        </p>
      ) : null}
      <p className="ws-section-sub mt-1">{subscriptionNote(plan)}</p>
    </Card>
  )
}
