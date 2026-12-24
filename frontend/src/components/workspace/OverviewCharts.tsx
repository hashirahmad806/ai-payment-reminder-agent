import { useState } from 'react'
import { Link } from 'react-router-dom'
import { formatWorkspaceMoney } from '../../lib/formatWorkspace'
import type { LoanStats } from '../../lib/loanStats'

const short = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 })
const day = (date: string) => new Date(`${date}T00:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
const loans = (count: number) => `${count} ${count === 1 ? 'loan' : 'loans'}`

/** Horizontal bars. The words and amounts carry the data; the bar only compares them. */
export function LatenessChart({ ages, currency }: { ages: LoanStats['ages']; currency: string }) {
  const most = Math.max(1, ...ages.map((age) => age.total))
  return (
    <section className="dash-panel">
      <div className="ws-panel-head">
        <div>
          <h2>Money owed, by how late it is</h2>
          <p>Unpaid loans today</p>
        </div>
      </div>
      <ul className="ws-ages">
        {ages.map((age) => (
          <li key={age.label}>
            <Link to={age.late ? '/app/due-queue?window=overdue' : '/app/borrowers'} className={age.late ? 'is-late' : undefined}>
              <span>
                {age.label} <small>{loans(age.count)}</small>
              </span>
              <strong className="font-mono">{formatWorkspaceMoney(age.total, currency)}</strong>
              <i aria-hidden="true">
                <b style={{ transform: `scaleX(${age.total / most})` }} />
              </i>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}

/** Six columns, one a week. Pointing at or tabbing to a column spells it out below. */
export function ComingDueChart({ weeks, currency }: { weeks: LoanStats['weeks']; currency: string }) {
  const [picked, setPicked] = useState(0)
  const most = Math.max(1, ...weeks.map((week) => week.total))
  const describe = (week: LoanStats['weeks'][number]) =>
    `${day(week.start)} to ${day(week.end)}: ${formatWorkspaceMoney(week.total, currency)} from ${loans(week.count)}`
  return (
    <section className="dash-panel">
      <div className="ws-panel-head">
        <div>
          <h2>Money due in the next six weeks</h2>
          <p>Each column is seven days, counted from today</p>
        </div>
      </div>
      <ul className="ws-weeks">
        {weeks.map((week, index) => (
          <li key={week.start}>
            <button
              type="button"
              aria-label={describe(week)}
              aria-pressed={picked === index}
              onClick={() => setPicked(index)}
              onFocus={() => setPicked(index)}
              onPointerEnter={() => setPicked(index)}
            >
              <span className="font-mono">{week.total ? short.format(week.total) : '0'}</span>
              <i aria-hidden="true">
                <b style={{ transform: `scaleY(${week.total / most})` }} />
              </i>
              <small>{day(week.start)}</small>
            </button>
          </li>
        ))}
      </ul>
      <p className="ws-weeks-caption" aria-hidden="true">{describe(weeks[picked])}</p>
    </section>
  )
}
