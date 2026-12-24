import {
  ArrowDown, ArrowRight, Check, PaperPlaneTilt, Pause, Play, Plus, ShieldCheck,
} from '@phosphor-icons/react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  bucketPill, COMPANIES, DELIVERY_STAGES, FAQ_ITEMS, LOAN_FILTERS, MARQUEE, PLANS, ROLES, SCENARIOS,
  type Bucket,
} from '../../components/public/publicData'
import { Lens } from '../../components/public/Lens'
import { MotionToggle } from '../../components/public/MotionToggle'
import { loanFace } from '../../components/public/story/cardArt'
import { SceneStage } from '../../components/public/story/SceneStage'
import { CheckList, PillLink, Reveal, SectionHead, StatusPill } from '../../components/public/PublicPrimitives'

const loadScene = () => import('../../components/public/story/ledgerScene')
const STILL = [COMPANIES[1].loans[0], COMPANIES[0].loans[1], COMPANIES[0].loans[0]].map((loan) => loanFace(loan, 'PKR'))

const STORY = [
  {
    step: 'Find',
    title: 'It finds the payment that is late.',
    text: 'PayPulse checks every due date in your loan book and sorts payments into late, due today and coming up.',
  },
  {
    step: 'Draft',
    title: 'It writes the message for you.',
    text: 'The name, amount, invoice and date come straight from your records, so the borrower reads the right details.',
  },
  {
    step: 'Approve',
    title: 'Then it stops and waits.',
    text: 'A person on your team reads the exact words and decides. Until then, the message cannot be sent.',
  },
  {
    step: 'Deliver',
    title: 'It tells you what really happened.',
    text: 'Sent, delivered and read are shown separately. A message that failed says so, with the reason.',
  },
]

const money = (amount: number, currency: string) => `${currency} ${amount.toLocaleString('en-US')}`

export function HomePage() {
  return (
    <div className="flint-page">
      <Story />
      <WorksWithBand />
      <ReadFirst />
      <Problem />
      <Solution />
      <Coverage />
      <Roles />
      <Plans />
      <Faq />
    </div>
  )
}

function Story() {
  return (
    <section className="story" id="top">
      <SceneStage load={loadScene} still={STILL} />
      <MotionToggle className="on-stage" />
      <div className="story-panels">
        <div className="story-panel story-hero">
          <div className="container-editorial">
            <div className="story-copy">
              <h1 className="story-title">
                Agentic speed.
                <br />
                <span>Human control.</span>
              </h1>
              <p className="story-lead">
                PayPulse finds late loan payments, writes a respectful WhatsApp reminder for each one, and sends nothing until
                your team approves it.
              </p>
              <div className="hero-cta-cluster">
                <PillLink to="/onboarding">Get Started</PillLink>
                <a href="#agent-demo" className="btn-pill btn-pill-ghost">
                  <span>Try the agent</span>
                  <ArrowDown size={16} weight="bold" aria-hidden="true" />
                </a>
              </div>
            </div>
          </div>
        </div>
        {STORY.map(({ step, title, text }) => (
          <div key={step} className={`story-panel ${step === 'Approve' ? 'is-waiting' : ''}`}>
            <div className="container-editorial">
              <div className="story-copy">
                <span className="story-step">{step}</span>
                <h2 className="story-heading">{title}</h2>
                <p className="story-lead">{text}</p>
              </div>
            </div>
          </div>
        ))}
      </div>
    </section>
  )
}

function ReadFirst() {
  const loans = COMPANIES[0].loans.slice(0, 3)
  return (
    <section className="flint-section read-first">
      <div className="container-editorial">
        <SectionHead title="Read every word before it leaves.">
          The borrower, the amount and the full message sit side by side.<span className="lens-hint"> Move over the picture to look closer.</span>
        </SectionHead>
        <figure className="review-tilt">
          <Lens>
            <div className="review-window">
              <div className="review-bar"><strong>Reminders</strong><span>{COMPANIES[0].name}</span></div>
              <div className="review-body">
                <ul className="review-list">
                  {loans.map((loan, index) => {
                    const pill = bucketPill(loan)
                    return (
                      <li key={loan.invoice} className={index === 0 ? 'is-open' : ''}>
                        <span><strong>{loan.borrower}</strong><small className="font-mono">{loan.invoice}</small></span>
                        <span><b className="font-mono tabular-nums">{money(loan.amount, 'PKR')}</b><StatusPill tone={pill.tone}>{pill.label}</StatusPill></span>
                      </li>
                    )
                  })}
                </ul>
                <div className="review-message">
                  <small>To Tariq Mehmood, <span className="font-mono">+92 314 842 1903</span></small>
                  <p>
                    Hello Tariq Mehmood, this is a reminder from Indus Microfinance. Your payment of PKR 68,500 for invoice
                    IMF-2041 was due on 28 November 2026. Please arrange the payment at your earliest convenience. Thank you.
                  </p>
                  <div className="review-actions"><span>Reject</span><span className="is-main"><Check size={15} weight="bold" aria-hidden="true" /> Approve</span></div>
                </div>
              </div>
            </div>
          </Lens>
          <figcaption>Sample records. No real borrower is shown.</figcaption>
        </figure>
      </div>
    </section>
  )
}

function WorksWithBand() {
  const [paused, setPaused] = useState(false)
  const label = `${paused ? 'Play' : 'Pause'} the moving list`
  return (
    <section className="flint-integrated-band" aria-label="Works with">
      <div className="container-editorial flint-integrated-inner">
        <span className="flint-integrated-label">Works with</span>
        <div className={`flint-integrated-logos osmo-marquee ${paused ? 'is-paused' : ''}`}>
          <div className="osmo-marquee-track">
            {[false, true].map((copy) => (
              <ul key={String(copy)} className="osmo-marquee-set" aria-hidden={copy}>
                {MARQUEE.map((item) => (
                  <li key={item.name} className="osmo-marquee-item">
                    <span>
                      {item.name}
                      {item.planned ? <small className="site-planned">Planned</small> : null}
                    </span>
                  </li>
                ))}
              </ul>
            ))}
          </div>
        </div>
        <button type="button" className="marquee-toggle" aria-label={label} title={label} onClick={() => setPaused(!paused)}>
          {paused ? <Play size={16} weight="bold" /> : <Pause size={16} weight="bold" />}
        </button>
      </div>
    </section>
  )
}

function Problem() {
  return (
    <section className="flint-section gap-section" id="problem">
      <div className="container-editorial gap-layout">
        <div className="gap-intro">
          <h2 className="flint-section-title">Why loan returns keep stalling.</h2>
          <p className="flint-section-subtitle">
            Lending teams do not lack effort. The loan book, the conversation and the proof of delivery live in three places.
          </p>
        </div>
        <div className="gap-list">
          <Reveal className="gap-item">
            <div>
              <h3>The loan book and the chat drift apart.</h3>
              <p>Due dates sit in a spreadsheet and reminders sit on a phone. Matching them takes the whole morning.</p>
            </div>
            <div className="gap-art" aria-hidden="true">
              <span className="gap-row font-mono"><b>IMF-2041</b><b>PKR 68,500</b><b>28 Nov</b></span>
              <span className="gap-bubble">Did Tariq pay this one?</span>
            </div>
          </Reveal>
          <Reveal className="gap-item">
            <div>
              <h3>One wrong amount starts an argument.</h3>
              <p>Borrowers answer respect and precision. A copied message with an old figure brings a dispute, not a payment.</p>
            </div>
            <div className="gap-art" aria-hidden="true">
              <span className="gap-bubble is-sent">Your payment of <s className="font-mono">PKR 86,500</s> <b className="font-mono">PKR 68,500</b> is due.</span>
            </div>
          </Reveal>
          <Reveal className="gap-item">
            <div>
              <h3>“Sent” is not the same as delivered.</h3>
              <p>A message can leave your phone and never arrive. Without a receipt, nobody knows who was really told.</p>
            </div>
            <div className="gap-art" aria-hidden="true">
              <ol className="gap-track"><li className="is-done">Sent</li><li>Delivered</li><li>Read</li></ol>
            </div>
          </Reveal>
        </div>
      </div>
    </section>
  )
}

function Solution() {
  return (
    <section className="flint-section flint-solution-section" id="agent-demo">
      <div className="container-editorial">
        <SectionHead dark title="One agent. The whole return loop.">
          PayPulse watches the loan book, prepares respectful drafts and brings your team in at the exact moment a decision is
          needed.
        </SectionHead>
        <Reveal className="flint-sim-showcase bezel-dark-outer">
          <Simulator />
        </Reveal>
        <Reveal className="flint-agent-note">
          <ShieldCheck size={18} weight="bold" aria-hidden="true" />
          <span><strong>This is an example.</strong> Nothing here is sent. In your workspace, a reminder also needs an approval and starts as a test run.</span>
        </Reveal>
      </div>
    </section>
  )
}

function Simulator() {
  const [scenarioId, setScenarioId] = useState(SCENARIOS[0].id)
  const [approved, setApproved] = useState(false)
  const scenario = SCENARIOS.find((item) => item.id === scenarioId)!
  return (
    <div className="bezel-dark-inner">
      <div className="sim-header">
        <strong className="sim-title"><span className="pulse-dot pulse-dot-bright" /> Agent at work</strong>
        <span className="sim-hint">Try an example</span>
      </div>
      <div className="sim-body">
        <div className="sim-scenario-tabs" role="group" aria-label="Examples">
          {SCENARIOS.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`sim-tab-btn ${item.id === scenarioId ? 'active' : ''}`}
              aria-pressed={item.id === scenarioId}
              onClick={() => { setScenarioId(item.id); setApproved(false) }}
            >
              {item.tab}
            </button>
          ))}
        </div>
        <div key={scenario.id} className="sim-run">
          <div className="sim-prompt-box">
            <span className="sim-label">{scenario.company}</span>
            <p>{scenario.prompt}</p>
          </div>
          <ol className="sim-steps">
            {scenario.steps.map((step, index) => (
              <li key={step.tool + index} className="sim-trace-step">
                <span className="sim-step-number">{index + 1}</span>
                <div>
                  <div className="sim-step-head"><strong>{step.tool}</strong><span>{step.source}</span></div>
                  <p>{step.detail}</p>
                </div>
              </li>
            ))}
          </ol>
          <div className="sim-draft-card">
            <span className="sim-draft-to">Draft for {scenario.recipient}</span>
            <p>{scenario.message}</p>
            <div className="sim-approve-row">
              <span aria-live="polite">{approved ? scenario.done : scenario.gate}</span>
              <button
                type="button"
                className={`btn-sim-approve ${approved ? 'dispatched' : ''}`}
                disabled={approved}
                onClick={() => setApproved(true)}
              >
                {approved ? <Check size={15} weight="bold" aria-hidden="true" /> : <PaperPlaneTilt size={15} weight="bold" aria-hidden="true" />}
                <span>{approved ? 'Approved' : 'Approve and send'}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

function Coverage() {
  const [companyId, setCompanyId] = useState(COMPANIES[0].id)
  const [filter, setFilter] = useState<Bucket | 'all'>('all')
  const company = COMPANIES.find((item) => item.id === companyId)!
  const loans = company.loans.filter((loan) => filter === 'all' || loan.bucket === filter)
  const overdue = company.loans.filter((loan) => loan.bucket === 'overdue').length
  return (
    <section className="flint-section flint-bento-section">
      <div className="container-editorial">
        <SectionHead title="A private loan book for each company.">
          Switch company to see how borrowers, amounts and reminders stay apart. These are sample records.
        </SectionHead>
        <Reveal className="book">
          <div className="book-companies" role="group" aria-label="Choose a sample company">
            {COMPANIES.map((item) => (
              <button key={item.id} type="button" aria-pressed={item.id === companyId} onClick={() => setCompanyId(item.id)}>
                {item.name}
              </button>
            ))}
          </div>
          <div className="book-body">
            <dl className="book-facts" aria-live="polite">
              <div><dt>Borrowers</dt><dd className="font-mono tabular-nums">{company.borrowers}</dd></div>
              <div><dt>Late now</dt><dd className="font-mono tabular-nums">{overdue}</dd></div>
              <div><dt>Sends through</dt><dd>{company.sender}</dd></div>
            </dl>
            <div className="book-filters" role="group" aria-label="Filter sample payments">
              {LOAN_FILTERS.map((item) => (
                <button key={item.id} type="button" aria-pressed={filter === item.id} onClick={() => setFilter(item.id)}>
                  {item.label}
                </button>
              ))}
            </div>
            <div className="data-table-wrap sample-table" tabIndex={0} role="region" aria-label="Sample payments">
              <table className="ledger-table">
                <thead><tr><th>Borrower</th><th>Invoice</th><th>Amount</th><th>Due date</th><th>Status</th></tr></thead>
                <tbody key={`${companyId}-${filter}`} className="site-swap">
                  {loans.map((loan) => {
                    const pill = bucketPill(loan)
                    return (
                      <tr key={loan.invoice}>
                        <td><strong>{loan.borrower}</strong><small className="font-mono">{loan.phone}</small></td>
                        <td className="font-mono">{loan.invoice}</td>
                        <td className="font-mono"><strong>{money(loan.amount, company.currency)}</strong></td>
                        <td className="font-mono">{loan.due}</td>
                        <td><StatusPill tone={pill.tone}>{pill.label}</StatusPill></td>
                      </tr>
                    )
                  })}
                  {loans.length === 0 ? <tr><td colSpan={5}>No sample payments here.</td></tr> : null}
                </tbody>
              </table>
            </div>
          </div>
        </Reveal>

        <Reveal className="proof-pair" stagger>
          <div className="proof-hold">
            <h3>Nothing leaves without a person.</h3>
            <p>Every draft stops until someone on your team checks the borrower, the amount and the words.</p>
            <div className="proof-hold-art" aria-hidden="true">
              <span>Reminder to Tariq Mehmood</span>
              <i />
              <b>Waiting for you</b>
            </div>
          </div>
          <div className="proof-receipts">
            <h3>Receipts you can trust.</h3>
            <p>A message that was only accepted is never shown as delivered. If it fails, you see the reason.</p>
            <ol className="proof-steps">
              {DELIVERY_STAGES.map((stage) => <li key={stage.label}>{stage.label}</li>)}
            </ol>
          </div>
        </Reveal>
      </div>
    </section>
  )
}

function Roles() {
  const [roleId, setRoleId] = useState(ROLES[0].id)
  const role = ROLES.find((item) => item.id === roleId)!
  return (
    <section className="flint-section roles-section">
      <div className="container-editorial">
        <h2 className="flint-section-title">What your team does with it each day.</h2>
        <Reveal className="roles-layout">
          <div className="roles-tabs" role="group" aria-label="Choose a role">
            {ROLES.map((item) => (
              <button key={item.id} type="button" aria-pressed={item.id === roleId} onClick={() => setRoleId(item.id)}>
                {item.label}
              </button>
            ))}
          </div>
          <div key={role.id} className="roles-panel site-swap">
            <h3>{role.headline}</h3>
            <CheckList items={role.bullets} />
          </div>
        </Reveal>
      </div>
    </section>
  )
}

function Plans() {
  return (
    <section className="flint-section flint-plans-section" id="plans">
      <div className="container-editorial">
        <SectionHead title="Pick the right level of involvement.">
          Both plans keep the human approval gate. The difference is who watches the queue and tunes the timing.
        </SectionHead>
        <Reveal className="flint-plan-grid" stagger>
          {PLANS.map((plan) => (
            <article key={plan.name} className={`flint-plan-card ${plan.featured ? 'flint-plan-card-featured' : ''}`}>
              <div className="flint-plan-top">
                <h3>{plan.name}</h3>
                <span className="plan-for">{plan.audience}</span>
                <p>{plan.text}</p>
                <div className="flint-plan-price">Custom price <span>{plan.unit}</span></div>
              </div>
              <ul className="flint-plan-features">
                {plan.features.map((feature) => (
                  <li key={feature}><Check size={16} weight="bold" aria-hidden="true" /> {feature}</li>
                ))}
              </ul>
              <PillLink to="/onboarding" tone={plan.featured ? 'primary' : 'dark'} className="flint-plan-cta">{plan.cta}</PillLink>
            </article>
          ))}
        </Reveal>
      </div>
    </section>
  )
}

function Faq() {
  const [open, setOpen] = useState<number | null>(0)
  return (
    <section className="flint-section flint-faq-section" id="faq">
      <div className="container-editorial flint-faq-grid">
        <Reveal>
          <h2 className="flint-section-title">Questions lenders ask us.</h2>
          <p className="flint-section-subtitle site-faq-lead">
            Any AI can write a reminder. What matters is whether it can work safely inside a lending team.
          </p>
          <Link to="/platform" className="btn-secondary-link">
            <span>Read how it works</span>
            <ArrowRight size={15} weight="bold" aria-hidden="true" />
          </Link>
        </Reveal>
        <Reveal className="flint-faq-list">
          {FAQ_ITEMS.map((item, index) => (
            <div key={item.q} className={`flint-faq-item ${open === index ? 'open' : ''}`}>
              <h3>
                <button type="button" aria-expanded={open === index} aria-controls={`faq-${index}`} onClick={() => setOpen(open === index ? null : index)}>
                  <span>{item.q}</span>
                  <span className="flint-faq-toggle"><Plus size={16} weight="bold" aria-hidden="true" /></span>
                </button>
              </h3>
              <div id={`faq-${index}`} className="site-faq-answer" inert={open !== index}>
                <div><p>{item.a}</p></div>
              </div>
            </div>
          ))}
        </Reveal>
      </div>
    </section>
  )
}
