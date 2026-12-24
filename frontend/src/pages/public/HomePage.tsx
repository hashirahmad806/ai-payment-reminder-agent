import {
  ArrowDown, ArrowRight, Check, PaperPlaneTilt, Pause, Play, Plus, ShieldCheck, Table,
} from '@phosphor-icons/react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  bucketPill, COMPANIES, FAQ_ITEMS, LOAN_FILTERS, MARQUEE, PLANS, ROLES, SCENARIOS,
  type Bucket,
} from '../../components/public/publicData'
import { Lens } from '../../components/public/Lens'
import { MotionToggle } from '../../components/public/MotionToggle'
import { loanFace } from '../../components/public/story/cardArt'
import { SceneStage } from '../../components/public/story/SceneStage'
import { CheckList, Eyebrow, PillLink, Reveal, SectionHead, StatusPill } from '../../components/public/PublicPrimitives'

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
      <ClosingCall />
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
    <section className="flint-section flint-problem-section" id="problem">
      <div className="container-editorial">
        <SectionHead title="Why loan returns keep stalling.">
          Lending teams do not lack effort. They lack a clean loop between the loan book, the borrower conversation and proof
          that a message arrived.
        </SectionHead>
        <Reveal className="flint-problem-grid" stagger>
          <article className="flint-problem-card flint-problem-card-lead">
            <span className="flint-problem-number">01</span>
            <h3>The ledger and the conversation drift apart.</h3>
            <p>Due dates live in a spreadsheet, reminders live on a phone and delivery proof lives somewhere else. Matching them takes the whole morning.</p>
            <div className="flint-problem-foot"><Table size={17} weight="bold" aria-hidden="true" /> Loan book, message and receipt in one place</div>
          </article>
          <article className="flint-problem-card">
            <span className="flint-problem-number">02</span>
            <h3>Generic messages strain relationships.</h3>
            <p>Borrowers respond to respect and precision. A blast that gets the amount or the date wrong creates arguments, not payments.</p>
          </article>
          <article className="flint-problem-card">
            <span className="flint-problem-number">03</span>
            <h3>“Sent” is not the same as delivered.</h3>
            <p>Accepted, delivered and answered are three different things. PayPulse never hides that behind one green tick.</p>
          </article>
        </Reveal>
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
        <Eyebrow dark><span className="pulse-dot pulse-dot-bright" /> <span>Agent at work</span></Eyebrow>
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
        <SectionHead title="One system for borrowers, loan returns and multi-company control.">
          Try the examples below. They use sample records and show how each company tracks payments, approvals and delivery.
        </SectionHead>
        <Reveal className="bento-asymmetric" stagger>
          <div className="bezel-outer span-8">
            <div className="bezel-inner bento-card-pad">
              <div>
                <div className="site-row-between bento-head">
                  <div>
                    <span className="site-kicker">Sample ledger</span>
                    <h3>{company.name}</h3>
                  </div>
                  <div className="site-filter-row" role="group" aria-label="Filter sample payments">
                    {LOAN_FILTERS.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        className={`status-pill fill-hover ${filter === item.id ? 'status-emerald' : 'status-neutral'}`}
                        aria-pressed={filter === item.id}
                        onClick={() => setFilter(item.id)}
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>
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
              <p className="bento-foot">Every amount and date a reminder uses comes from a row like these.</p>
            </div>
          </div>

          <div className="bezel-dark-outer span-4">
            <div className="bezel-dark-inner bento-card-pad">
              <div>
                <Eyebrow dark>Strict guardrail</Eyebrow>
                <h3 className="bento-dark-title">Zero unapproved messages leave your company.</h3>
                <p>Every draft waits until someone on your team checks the recipient, the amount and the words.</p>
              </div>
              <div className="bento-policy">
                <div><span>Sending rule</span><span className="font-mono">Always on</span></div>
                <strong>A person approves every message</strong>
                <small>A test run is offered before every real WhatsApp send.</small>
              </div>
            </div>
          </div>

          <div className="bezel-outer span-5">
            <div className="bezel-inner bento-card-pad">
              <div>
                <span className="site-kicker">Delivery integrity</span>
                <h3>Honest tracking from queued to read.</h3>
                <p>A message that was only accepted is never shown as delivered.</p>
                <ul className="bento-states">
                  <li><span>1. Queued, not confirmed</span><StatusPill tone="warning">Accepted</StatusPill></li>
                  <li><span>2. Sent, then delivered</span><StatusPill tone="emerald">Receipt</StatusPill></li>
                  <li><span>3. Failed</span><StatusPill tone="danger">With the reason</StatusPill></li>
                </ul>
              </div>
            </div>
          </div>

          <div className="bezel-outer span-7">
            <div className="bezel-inner bento-card-pad">
              <div>
                <span className="site-kicker">Multi-company workspace</span>
                <h3>Each company runs its own private dashboard.</h3>
                <div className="site-choice-row" role="group" aria-label="Choose a sample company">
                  {COMPANIES.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      className={`btn-secondary-link ${item.id === companyId ? 'is-chosen' : ''}`}
                      aria-pressed={item.id === companyId}
                      onClick={() => setCompanyId(item.id)}
                    >
                      {item.name}
                    </button>
                  ))}
                </div>
                <dl className="bento-tenant-metrics" aria-live="polite">
                  <div><dt>Borrowers</dt><dd className="font-mono">{company.borrowers}</dd></div>
                  <div><dt>Overdue</dt><dd className="font-mono">{overdue}</dd></div>
                  <div><dt>WhatsApp channel</dt><dd>{company.sender}</dd></div>
                </dl>
              </div>
              <div className="site-row-between">
                <p className="bento-foot">Borrowers, history and access stay separate for each company.</p>
                <PillLink to="/onboarding" tone="dark" className="is-small">Create yours</PillLink>
              </div>
            </div>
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
    <section className="flint-section flint-roles-section">
      <div className="container-editorial">
        <Reveal className="bezel-outer">
          <div className="bezel-inner site-roles">
            <div className="site-row-between">
              <div>
                <Eyebrow>Built for every role</Eyebrow>
                <h2>How your lending team uses PayPulse daily</h2>
              </div>
              <div className="site-choice-row" role="group" aria-label="Choose a role">
                {ROLES.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className={`btn-secondary-link ${item.id === roleId ? 'is-chosen-dark' : ''}`}
                    aria-pressed={item.id === roleId}
                    onClick={() => setRoleId(item.id)}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>
            <div key={role.id} className="role-split-responsive site-swap">
              <div>
                <h3>{role.headline}</h3>
                <CheckList items={role.bullets} />
              </div>
              <div className="site-metric">
                <span>{role.metric}</span>
                <strong className="font-mono">{role.value}</strong>
                <PillLink to="/onboarding" className="is-wide">Create workspace</PillLink>
              </div>
            </div>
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
                <Eyebrow dark={plan.featured}>{plan.eyebrow}</Eyebrow>
                <h3>{plan.name}</h3>
                <p>{plan.text}</p>
                <div className="flint-plan-price">Custom <span>{plan.unit}</span></div>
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
          <Eyebrow>Common questions</Eyebrow>
          <h2 className="flint-section-title">Why teams choose an agent, not another bot.</h2>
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

function ClosingCall() {
  return (
    <section className="flint-final-cta">
      <Reveal className="container-editorial flint-final-cta-inner">
        <div>
          <Eyebrow dark>Ready when your team is</Eyebrow>
          <h2>Give PayPulse the returns.<br />Keep the final say.</h2>
          <p>Add your borrowers, choose your WhatsApp channel and review your first draft.</p>
        </div>
        <div className="flint-final-cta-actions">
          <PillLink to="/onboarding">Get Started</PillLink>
          <Link to="/platform" className="btn-pill btn-pill-ghost">
            <span>See how it works</span>
            <ArrowRight size={16} weight="bold" aria-hidden="true" />
          </Link>
        </div>
      </Reveal>
    </section>
  )
}
