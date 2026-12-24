import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { CADENCE, PROFILES } from '../../components/public/publicData'
import { Eyebrow, Reveal, StatusPill } from '../../components/public/PublicPrimitives'

export function SolutionsPage() {
  const [params, setParams] = useSearchParams()
  const [step, setStep] = useState(0)
  const profile = PROFILES.find((item) => item.id === params.get('profile')) ?? PROFILES[0]
  const cadence = CADENCE[step]

  return (
    <>
      <section className="subpage-header customers-page-header">
        <div className="container-editorial">
          <Eyebrow>Customers · lending teams</Eyebrow>
          <h1 className="hero-title">A recovery workflow shaped around the way you lend.</h1>
          <p className="hero-lead">
            Pick a type of lending to see how payments, reminder timing and approvals can fit together.
          </p>
          <p className="solutions-demo-note">The examples use sample data. They are not customer accounts or results.</p>
        </div>
      </section>

      <section className="section-breath">
        <div className="container-editorial">
          <Reveal>
            <div className="solutions-industry-picker" role="group" aria-label="Choose a type of lending">
              {PROFILES.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={`solutions-industry-tab ${item.id === profile.id ? 'is-active' : ''}`}
                  aria-pressed={item.id === profile.id}
                  onClick={() => setParams({ profile: item.id }, { replace: true, preventScrollReset: true })}
                >
                  {item.title}
                </button>
              ))}
            </div>
          </Reveal>

          <Reveal className="bezel-outer solutions-industry-panel">
            <div className="bezel-inner">
              <div key={profile.id} className="site-swap">
                <div className="solutions-panel-heading">
                  <div>
                    <span className="solutions-panel-kicker">Selected profile</span>
                    <h2>{profile.title}</h2>
                    <p>{profile.tagline}</p>
                  </div>
                  <StatusPill tone="info">Example set-up</StatusPill>
                </div>
                <dl className="solutions-kpi-grid">
                  {profile.facts.map((fact) => (
                    <div key={fact.label} className="solutions-kpi"><dt>{fact.label}</dt><dd>{fact.value}</dd></div>
                  ))}
                </dl>
                <ol className="solutions-workflow-list">
                  {profile.workflow.map((text, index) => (
                    <li key={text} className="solutions-workflow-item">
                      <span className="solutions-workflow-index">0{index + 1}</span>
                      <span>{text}</span>
                    </li>
                  ))}
                </ol>
              </div>
            </div>
          </Reveal>

          <Reveal className="bezel-dark-outer solutions-cadence-panel">
            <div className="bezel-dark-inner">
              <div className="solutions-cadence-heading">
                <div>
                  <Eyebrow dark>Interactive example</Eyebrow>
                  <h2>See how a reminder changes with the due date.</h2>
                  <p>Choose a moment to preview a respectful message for {profile.title.toLowerCase()}.</p>
                </div>
                <span className="solutions-cadence-safety">Approval always required</span>
              </div>
              <div className="solutions-cadence-tabs" role="group" aria-label="Choose a moment">
                {CADENCE.map((item, index) => (
                  <button
                    key={item.when}
                    type="button"
                    className={`solutions-cadence-tab ${index === step ? 'is-active' : ''}`}
                    aria-pressed={index === step}
                    onClick={() => setStep(index)}
                  >
                    <span className="font-mono">{item.when}</span>
                    <strong>{item.title}</strong>
                  </button>
                ))}
              </div>
              <div className="solutions-message-preview" aria-live="polite">
                <div>
                  <strong>{cadence.when}</strong>
                  <StatusPill tone={cadence.tone}>{cadence.status}</StatusPill>
                </div>
                <p key={`${profile.id}-${step}`} className="site-swap">{cadence.text(profile.sample)}</p>
              </div>
            </div>
          </Reveal>
        </div>
      </section>
    </>
  )
}
