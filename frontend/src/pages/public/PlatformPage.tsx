import { ShieldCheck } from '@phosphor-icons/react'
import { CAPABILITIES, PIPELINE, PLATFORM_POINTS } from '../../components/public/publicData'
import { MotionToggle } from '../../components/public/MotionToggle'
import { PillLink, Reveal } from '../../components/public/PublicPrimitives'
import { SceneStage } from '../../components/public/story/SceneStage'
import { Link } from 'react-router-dom'

const loadScene = () => import('../../components/public/story/stackScene')
const STILL = [
  { title: 'Late payment found', detail: 'Step 1', amount: 'PKR 68,500', date: '', status: 'Overdue', tone: 'danger' as const },
  { title: 'Reminder written', detail: 'Step 3', amount: 'PKR 68,500', date: '', status: 'Not sent', tone: 'info' as const },
  { title: 'Waiting for you', detail: 'Step 4', amount: 'PKR 68,500', date: '', status: 'A person decides', tone: 'warning' as const },
]

export function PlatformPage() {
  return (
    <>
      <section className="story" id="workflow">
        <SceneStage load={loadScene} still={STILL} />
        <MotionToggle className="on-stage" />
        <div className="story-panels">
          <div className="story-panel story-hero">
            <div className="container-editorial">
              <div className="story-copy">
                <h1 className="story-title">Six steps. <span>One human decision.</span></h1>
                <p className="story-lead">
                  Scroll to follow one late payment through PayPulse, from your loan book to the borrower's phone.
                </p>
                <div className="hero-cta-cluster">
                  <PillLink to="/onboarding">Get Started</PillLink>
                  <Link to="/integrations" className="btn-pill btn-pill-ghost">See integrations</Link>
                </div>
              </div>
            </div>
          </div>
          {PIPELINE.map((stage, index) => (
            <div key={stage.title} className={`story-panel ${stage.tag === 'Approve' ? 'is-waiting' : ''}`}>
              <div className="container-editorial">
                <div className="story-copy">
                  <span className="story-step">Step {index + 1} of {PIPELINE.length}</span>
                  <h2 className="story-heading">{stage.title}</h2>
                  <p className="story-lead">{stage.summary}</p>
                  <p className="story-rule"><ShieldCheck size={20} weight="fill" aria-hidden="true" /> {stage.rule}</p>
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="section-breath">
        <div className="container-editorial">
          <Reveal className="bezel-dark-outer">
            <div className="bezel-dark-inner site-card-pad site-points">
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

          <h2 className="site-block-title">Beyond the six steps</h2>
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
