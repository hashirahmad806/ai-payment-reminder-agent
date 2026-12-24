import { CAPABILITIES, PLATFORM_POINTS } from '../../components/public/publicData'
import { Eyebrow, PillLink, Reveal } from '../../components/public/PublicPrimitives'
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
