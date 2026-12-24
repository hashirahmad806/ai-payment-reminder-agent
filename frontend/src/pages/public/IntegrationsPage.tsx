import { Fragment, useState } from 'react'
import { DELIVERY_STAGES, SHEET_MAPPING } from '../../components/public/publicData'
import { MotionToggle } from '../../components/public/MotionToggle'
import { SceneStage } from '../../components/public/story/SceneStage'
import { PillLink, Reveal, StatusPill, type StatusTone } from '../../components/public/PublicPrimitives'
import { statusLabel, statusTone } from '../../components/public/publicStatus'
import { usePublicProviderStatus } from '../../components/public/usePublicProviderStatus'

const TONES: Record<ReturnType<typeof statusTone>, StatusTone> = {
  ok: 'emerald',
  warn: 'warning',
  danger: 'danger',
  neutral: 'neutral',
}

const loadScene = () => import('../../components/public/story/hubScene')
const STILL = [
  { title: 'Groq or OpenAI', detail: 'Writes the draft', amount: 'AI', date: '', status: 'Available', tone: 'info' as const },
  { title: 'Green-API or Meta', detail: 'Sends the message', amount: 'WhatsApp', date: '', status: 'Available', tone: 'info' as const },
  { title: 'PayPulse', detail: 'Holds it until you decide', amount: 'You approve', date: '', status: 'Always on', tone: 'primary' as const },
]

export function IntegrationsPage() {
  const [stage, setStage] = useState(0)
  const { providers } = usePublicProviderStatus()
  const live = (name: string) => {
    const status = providers.find((provider) => provider.name === name)?.status ?? 'unknown'
    return <StatusPill tone={TONES[statusTone(status)]}>{statusLabel(status)}</StatusPill>
  }

  return (
    <>
      <section className="story is-single">
        <SceneStage load={loadScene} still={STILL} />
        <MotionToggle className="on-stage" />
        <div className="story-panels">
          <div className="story-panel story-hero">
            <div className="container-editorial">
              <div className="story-copy">
                <h1 className="story-title">One centre for <span>messages and AI.</span></h1>
                <p className="story-lead">
                  PayPulse sits between your loan book, the AI that writes and the WhatsApp service that sends. Nothing passes
                  through until you approve it.
                </p>
                <div className="hero-cta-cluster">
                  <PillLink to="/onboarding">Get Started</PillLink>
                  <a href="#services" className="btn-pill btn-pill-ghost">See what connects</a>
                </div>
                <p className="scene-note">Faded cards are planned and not built yet.</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="section-breath" id="services">
        <div className="container-editorial">
          <Reveal className="integration-split-grid">
            <div className="site-stack">
              <div className="bezel-dark-outer">
                <div className="bezel-dark-inner site-card-pad site-provider">
                  <div className="site-row-between"><h2>WhatsApp delivery</h2>{live('whatsapp')}</div>
                  <p>Link a number to Green-API by QR code, or use an approved Meta Cloud API sender. Receipts keep each delivery state apart.</p>
                  <div className="delivery-demo">
                    <div className="delivery-demo-steps" role="group" aria-label="Choose an example delivery state">
                      {DELIVERY_STAGES.map((item, index) => (
                        <button
                          key={item.label}
                          type="button"
                          className={`delivery-demo-step ${index <= stage ? 'is-complete' : ''} ${index === stage ? 'is-current' : ''}`}
                          aria-pressed={index === stage}
                          onClick={() => setStage(index)}
                        >
                          <span className="font-mono">0{index + 1}</span>{item.label}
                        </button>
                      ))}
                    </div>
                    <p className="delivery-demo-response" aria-live="polite">
                      <strong>{DELIVERY_STAGES[stage].label}</strong> · {DELIVERY_STAGES[stage].detail} <span>Example</span>
                    </p>
                  </div>
                </div>
              </div>
              <div className="bezel-outer">
                <div className="bezel-inner site-card-pad site-provider">
                  <div className="site-row-between"><h2>AI drafting</h2>{live('gemini')}</div>
                  <p>Groq or OpenAI writes the reminder drafts and answers questions about your ledger. Google Gemini is planned.</p>
                </div>
              </div>
              <div className="bezel-outer">
                <div className="bezel-inner site-card-pad site-provider">
                  <div className="site-row-between"><h2>Google Sign-In</h2>{live('google')}</div>
                  <p>Your team can sign in with Google once the server has a client ID. Email and password always work.</p>
                </div>
              </div>
            </div>

            <div className="bezel-outer">
              <div className="bezel-inner site-card-pad site-provider">
                <div className="site-row-between"><h2>Google Sheets sync</h2><StatusPill tone="neutral">Planned</StatusPill></div>
                <p>This is how your loan sheet will map to PayPulse. The sync is not built yet, so today you add records in the workspace.</p>
                <div className="data-table-wrap" tabIndex={0} role="region" aria-label="Planned sheet mapping">
                  <table className="ledger-table is-compact">
                    <thead><tr><th>Sheet column</th><th>PayPulse field</th><th>Direction</th></tr></thead>
                    <tbody>
                      {SHEET_MAPPING.map((row) => (
                        <tr key={row.column}>
                          <td className="font-mono">{row.column.split('_').map((part, index) => <Fragment key={part}>{index > 0 ? <>_<wbr /></> : null}{part}</Fragment>)}</td>
                          <td>{row.field}</td>
                          <td><StatusPill tone={row.tone}>{row.direction}</StatusPill></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="site-planned-note">
                  <strong>Gmail notices are planned too</strong>
                  <span>Email reminders beside WhatsApp, for borrowers who need something formal.</span>
                </div>
              </div>
            </div>
          </Reveal>
        </div>
      </section>
    </>
  )
}
