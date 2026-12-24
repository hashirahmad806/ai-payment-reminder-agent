import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { CADENCE, PROFILES } from '../../components/public/publicData'
import { MotionToggle } from '../../components/public/MotionToggle'
import { SceneStage } from '../../components/public/story/SceneStage'
import { Reveal, StatusPill } from '../../components/public/PublicPrimitives'

const loadScene = () => import('../../components/public/story/fanScene')
const STILL = [PROFILES[2], PROFILES[1], PROFILES[0]].map((item) => ({ title: item.title, detail: item.sample.invoice, amount: item.sample.amount, date: '', status: 'Example', tone: 'primary' as const }))

export function SolutionsPage() {
  const [params, setParams] = useSearchParams()
  const [step, setStep] = useState(0)
  const profile = PROFILES.find((item) => item.id === params.get('profile')) ?? PROFILES[0]
  const cadence = CADENCE[step]

  return (
    <>
      <section className="story is-single">
        <SceneStage load={loadScene} pick={PROFILES.indexOf(profile)} still={STILL} />
        <MotionToggle className="on-stage" />
        <div className="story-panels">
          <div className="story-panel story-hero">
            <div className="container-editorial">
              <div className="story-copy">
                <h1 className="story-title">Built around <span>the way you lend.</span></h1>
                <p className="story-lead">Pick your type of lending. The timing, the channel and the message change to fit.</p>
                <div className="scene-picker" role="group" aria-label="Choose a type of lending">
                  {PROFILES.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      aria-pressed={item.id === profile.id}
                      onClick={() => setParams({ profile: item.id }, { replace: true, preventScrollReset: true })}
                    >
                      {item.title}
                    </button>
                  ))}
                </div>
                <p className="scene-note">Sample amounts. No real borrower is shown.</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="section-breath">
        <div className="container-editorial">
          <Reveal className="bezel-outer solutions-industry-panel">
            <div className="bezel-inner">
              <div key={profile.id} className="site-swap">
                <div className="solutions-panel-heading">
                  <div>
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
