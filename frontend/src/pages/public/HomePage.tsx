import {
  ArrowRight, Buildings, ChatCircleDots, Check, PaperPlaneTilt, Pause, Play, Plus, ShieldCheck, Sparkle, Table,
} from '@phosphor-icons/react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  bucketPill, COMPANIES, FAQ_ITEMS, LOAN_FILTERS, MARQUEE, PIPELINE, PLANS, ROLES, SCENARIOS, STACK_TILES,
  type Bucket,
} from '../../components/public/publicData'
import { CheckList, Eyebrow, PillLink, Reveal, SectionHead, StatusPill } from '../../components/public/PublicPrimitives'

const LOOP = ['Find due', 'Draft', 'Approve', 'Dispatch', 'Verify', 'Learn']
const LOOP_STEPS = ['Find who is due', 'Create the draft', 'Human review', 'Send on WhatsApp', 'Verify receipt', 'Learn from replies']
const PROOF = [
  { icon: ShieldCheck, title: '100% gated', text: 'A person approves every send' },
  { icon: Buildings, title: 'Per company', text: 'Separate, private workspaces' },
  { icon: ChatCircleDots, title: 'Asks why', text: 'Surveys when a payment is late' },
  { icon: PaperPlaneTilt, title: 'Honest receipts', text: 'Queued is never called delivered' },
]

const money = (amount: number, currency: string) => `${currency} ${amount.toLocaleString('en-US')}`

export function HomePage() {
  return (
    <div className="flint-page">
      <Hero />
      <WorksWithBand />
      <Statement />
      <Problem />
      <Solution />
      <Workflow />
      <Coverage />
      <Stack />
      <Roles />
      <Plans />
      <Faq />
      <ClosingCall />
    </div>
  )
}

function Hero() {
  return (
    <section className="flint-hero" id="top">
      <div className="container-editorial">
        <Link to="/platform" className="site-announcement">
          <span className="announcement-badge">New</span>
          <span>PayPulse can now ask borrowers why a payment is late</span>
          <ArrowRight size={13} weight="bold" aria-hidden="true" />
        </Link>
      </div>
      <div className="container-editorial flint-hero-grid">
        <Reveal className="flint-hero-copy">
          <span className="eyebrow-pill flint-eyebrow">
            <span className="pulse-dot" />
            <span>Agentic recovery, human-approved</span>
          </span>
          <h1 className="flint-hero-title">
            Agentic speed.
            <br />
            <span>Human control.</span>
          </h1>
          <p className="flint-hero-lead">
            PayPulse runs the loan-return loop for your lending company. It finds payments that are due, drafts respectful
            WhatsApp reminders, waits for your approval, then checks delivery.
          </p>
          <div className="hero-cta-cluster">
            <PillLink to="/onboarding">Get Started</PillLink>
            <a href="#agent-demo" className="btn-secondary-link">
              <span>See the agent work</span>
              <ArrowRight size={15} weight="bold" aria-hidden="true" />
            </a>
          </div>
          <div className="flint-proof-rail">
            {PROOF.map(({ icon: Icon, title, text }) => (
              <div key={title} className="flint-proof-item">
                <span className="flint-proof-icon"><Icon size={18} weight="bold" aria-hidden="true" /></span>
                <span><strong>{title}</strong>{text}</span>
              </div>
            ))}
          </div>
        </Reveal>

        <Reveal className="flint-hero-art">
          <div className="flint-loop-shell" role="img" aria-label={`The PayPulse loop: ${LOOP.join(', ')}`}>
            <div className="flint-loop-glow flint-loop-glow-a" />
            <div className="flint-loop-glow flint-loop-glow-b" />
            <svg className="flint-loop-svg" viewBox="0 0 520 520" aria-hidden="true">
              <defs>
                <linearGradient id="flintLoopGradient" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="var(--color-primary)" />
                  <stop offset="48%" stopColor="var(--color-primary-lift)" />
                  <stop offset="100%" stopColor="var(--color-primary-glow)" />
                </linearGradient>
                <filter id="flintLoopShadow" x="-40%" y="-40%" width="180%" height="180%">
                  <feGaussianBlur stdDeviation="9" />
                </filter>
              </defs>
              <g fill="none" strokeLinecap="round">
                <circle cx="260" cy="260" r="178" stroke="rgba(15,23,42,0.07)" strokeWidth="30" />
                <circle cx="260" cy="260" r="178" stroke="url(#flintLoopGradient)" strokeWidth="14" strokeDasharray="250 868" filter="url(#flintLoopShadow)" opacity="0.45" />
                <circle cx="260" cy="260" r="178" stroke="url(#flintLoopGradient)" strokeWidth="8" strokeDasharray="250 868" />
              </g>
              <circle cx="260" cy="82" r="7" fill="var(--color-primary)" />
              <circle cx="438" cy="260" r="7" fill="var(--color-primary-lift)" />
              <circle cx="260" cy="438" r="7" fill="var(--color-obsidian)" />
              <circle cx="82" cy="260" r="7" fill="var(--color-primary-bright)" />
            </svg>
            <div className="flint-loop-core">
              <span className="flint-loop-kicker">PayPulse agent</span>
              <span className="flint-loop-mark"><Sparkle size={30} weight="duotone" aria-hidden="true" /></span>
              <strong>Return loop active</strong>
              <span className="flint-loop-kicker">Human gated</span>
            </div>
            {LOOP.map((label, index) => (
              <div key={label} className={`flint-loop-node loop-node-${'abcdef'[index]}`}>
                <span>0{index + 1}</span> {label}
              </div>
            ))}
          </div>
          <p className="flint-hero-caption">
            <span className="pulse-dot pulse-dot-bright" />
            <span>Six steps, one approval gate, a smarter next cycle</span>
          </p>
        </Reveal>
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

function Statement() {
  return (
    <section className="flint-section flint-quote-section">
      <div className="container-editorial">
        <Reveal>
          <div className="flint-quote-card">
            <p className="site-statement">
              The speed of an assistant, with the discipline of a branch manager. Drafts arrive ready, but nothing reaches a
              borrower until you approve it.
            </p>
            <div className="site-statement-source">
              <span className="flint-quote-avatar"><ShieldCheck size={18} weight="bold" aria-hidden="true" /></span>
              <span><strong>The PayPulse promise</strong><small>Built into every reminder and every survey</small></span>
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  )
}

function Problem() {
  return (
    <section className="flint-section flint-problem-section" id="problem">
      <div className="container-editorial">
        <SectionHead eyebrow="The operations problem" title="Why loan returns keep stalling.">
          Lending teams do not lack effort. They lack a clean loop between the loan book, the borrower conversation and proof
          that a message arrived.
        </SectionHead>
        <Reveal className="flint-problem-grid" stagger>
          <article className="flint-problem-card flint-problem-card-lead">
            <span className="flint-problem-number">01</span>
            <h3>The ledger and the conversation drift apart.</h3>
            <p>Due dates live in a spreadsheet, reminders live on a phone and delivery proof lives somewhere else. Matching them takes the whole morning.</p>
            <div className="flint-problem-foot"><Table size={17} weight="bold" aria-hidden="true" /> Ledger, message and receipt in one place</div>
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
        <SectionHead dark eyebrow="The answer: PayPulse" title="One agent. The whole return loop.">
          PayPulse watches the loan book, prepares respectful drafts and brings your team in at the exact moment a decision is
          needed.
        </SectionHead>
        <Reveal className="flint-loop-steps" stagger>
          {LOOP_STEPS.map((label, index) => (
            <div key={label} className="flint-loop-step">
              <span className="font-mono">0{index + 1}</span>
              <strong>{label}</strong>
              {index < LOOP_STEPS.length - 1 ? (
                <span className="flint-loop-arrow"><ArrowRight size={14} weight="bold" aria-hidden="true" /></span>
              ) : null}
            </div>
          ))}
        </Reveal>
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
                  <div className="sim-step-head"><code>{step.tool}</code><span>{step.source}</span></div>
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

function Workflow() {
  const [active, setActive] = useState(0)
  const stage = PIPELINE[active]
  return (
    <section className="flint-section flint-work-section" id="workflow">
      <div className="container-editorial">
        <SectionHead eyebrow="From ledger to receipt" title="Built like an operator, not a chatbot.">
          Exact date checks, visible steps, separate companies and a strict approval line. The agent assists and your policy
          decides.
        </SectionHead>
        <Reveal className="pipeline-layout">
          <div className="pipeline-steps-rail" role="group" aria-label="Workflow stages">
            {PIPELINE.map((item, index) => (
              <button
                key={item.tag}
                type="button"
                className={`pipeline-step-btn ${index === active ? 'active' : ''}`}
                aria-pressed={index === active}
                onClick={() => setActive(index)}
              >
                <span className="step-num-badge">0{index + 1}</span>
                <span className="pipeline-step-copy"><strong>{item.title}</strong><small>{item.tag}</small></span>
                <ArrowRight size={16} weight="bold" aria-hidden="true" />
              </button>
            ))}
          </div>
          <div className="bezel-outer">
            <div className="bezel-inner pipeline-panel" aria-live="polite">
              <div key={stage.tag} className="site-swap">
                <div className="site-row-between">
                  <Eyebrow>Stage 0{active + 1}</Eyebrow>
                  <StatusPill tone="emerald">{stage.tag}</StatusPill>
                </div>
                <h3>{stage.title}</h3>
                <p>{stage.summary}</p>
                <div className="site-code">
                  <span>{stage.panel}</span>
                  <pre>{stage.lines.join('\n')}</pre>
                </div>
              </div>
              <p className="pipeline-rule">
                <ShieldCheck size={18} weight="bold" aria-hidden="true" />
                <span><strong>Always true:</strong> {stage.rule}</span>
              </p>
            </div>
          </div>
        </Reveal>
      </div>
    </section>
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
        <SectionHead eyebrow="Everything in one place" title="One system for borrowers, loan returns and multi-company control.">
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
                <div className="data-table-wrap" tabIndex={0} role="region" aria-label="Sample payments">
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
                <div><span>Sending rule</span><span className="font-mono">Enforced</span></div>
                <code>reviewer_confirmed === true</code>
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

function Stack() {
  return (
    <section className="flint-section flint-integrations-section" id="stack">
      <div className="container-editorial">
        <SectionHead eyebrow="Channels and tools" title="Runs inside the tools your team already trusts.">
          WhatsApp and AI drafting work today. Google Sheets, Gemini and Gmail are planned, and we say so.
        </SectionHead>
        <Reveal className="integration-split-grid">
          <div className="bezel-outer">
            <div className="bezel-inner site-card-pad">
              <div className="site-row-between">
                <h3>AI and Google</h3>
                <Link to="/integrations" className="status-pill status-info">See all integrations</Link>
              </div>
              <div className="integration-list-row">
                {STACK_TILES.map((tile) => (
                  <div key={tile.name} className="integration-tile">
                    <div className="site-row-between"><strong>{tile.name}</strong><StatusPill tone={tile.tone}>{tile.status}</StatusPill></div>
                    <p>{tile.text}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
          <div className="bezel-dark-outer">
            <div className="bezel-dark-inner site-card-pad site-rails">
              <div>
                <Eyebrow dark>WhatsApp channels</Eyebrow>
                <h3>Green-API and Meta Cloud API, your choice.</h3>
                <p>Link a WhatsApp number by QR code, or use an approved Meta business sender with message templates.</p>
              </div>
              <ul>
                <li className="is-lead"><div><strong>Green-API</strong><small>Reminders, surveys and replies</small></div><StatusPill tone="emerald">Available</StatusPill></li>
                <li><div><strong>Meta Cloud API</strong><small>Approved business templates</small></div><StatusPill tone="emerald">Available</StatusPill></li>
              </ul>
              <PillLink to="/integrations" className="is-wide">Explore integrations</PillLink>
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
        <SectionHead eyebrow="Ways to run PayPulse" title="Pick the right level of involvement.">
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
