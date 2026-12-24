import { ArrowRight, ShieldCheck } from '@phosphor-icons/react'
import { useState } from 'react'
import { CAPABILITIES, PIPELINE, PLATFORM_POINTS } from '../../components/public/publicData'
import { Eyebrow, PillLink, Reveal, SectionHead, StatusPill } from '../../components/public/PublicPrimitives'
import { Link } from 'react-router-dom'

export function PlatformPage() {
  return (
    <>
      <section className="subpage-header">
        <div className="container-editorial">
          <Eyebrow>How PayPulse works</Eyebrow>
          <h1 className="hero-title">Inside the PayPulse agent loop.</h1>
          <p className="hero-lead">
            The agent reads your ledger, shows its steps and stops at a human decision. It never invents a balance and never
            sends a message on its own.
          </p>
          <div className="hero-cta-cluster">
            <PillLink to="/onboarding">Get Started</PillLink>
            <Link to="/integrations" className="btn-secondary-link">See channels and tools</Link>
          </div>
        </div>
      </section>

      <Workflow />

      <section className="section-breath">
        <div className="container-editorial">
          <Reveal className="bezel-dark-outer">
            <div className="bezel-dark-inner site-card-pad site-points">
              <Eyebrow dark>What keeps it safe</Eyebrow>
              <h2>The AI writes. Fixed rules decide.</h2>
              <div className="site-point-grid">
                {PLATFORM_POINTS.map((point, index) => (
                  <div key={point.title}>
                    <span className="font-mono">0{index + 1} · {point.label}</span>
                    <h3>{point.title}</h3>
                    <p>{point.text}</p>
                  </div>
                ))}
              </div>
            </div>
          </Reveal>

          <h2 className="site-block-title">What the agent can do</h2>
          <Reveal className="site-capability-grid" stagger>
            {CAPABILITIES.map((item) => (
              <article key={item.name} className="bezel-outer">
                <div className="bezel-inner site-card-pad">
                  <h3>{item.name}</h3>
                  <span className="site-tag font-mono">{item.tag}</span>
                  <p>{item.text}</p>
                </div>
              </article>
            ))}
          </Reveal>
        </div>
      </section>
    </>
  )
}

function Workflow() {
  const [active, setActive] = useState(0)
  const stage = PIPELINE[active]
  return (
    <section className="flint-section flint-work-section" id="workflow">
      <div className="container-editorial">
        <SectionHead eyebrow="Step by step" title="Six stages, from record to receipt.">
          Choose a stage to see what it reads, what it may do and the rule it always follows.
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
