import { useEffect, useRef, useState } from 'react'
import { prefersReducedMotion } from '../../../lib/publicMotion'
import { COMPANIES } from '../publicData'
import { loanFace } from './cardArt'
import type { LedgerScene } from './ledgerScene'
import { storyPosition } from './timeline'

const STILL_CARDS = [COMPANIES[1].loans[0], COMPANIES[0].loans[1], COMPANIES[0].loans[0]].map((loan) => loanFace(loan, 'PKR'))

function canShow3D() {
  if (prefersReducedMotion() || typeof WebGL2RenderingContext === 'undefined') return false
  return !(navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData
}

/** The moving picture behind the story. It is decoration: the words beside it say the same thing. */
export function StoryStage() {
  const stageRef = useRef<HTMLDivElement | null>(null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const [live, setLive] = useState(false)

  useEffect(() => {
    const stage = stageRef.current
    const canvas = canvasRef.current
    const story = stage?.parentElement
    if (!stage || !canvas || !story || !canShow3D()) return
    let stopped = false
    let scene: LedgerScene | null = null

    const onScroll = () => scene?.setStory(storyPosition(story.getBoundingClientRect().top, stage.clientHeight))
    const onPointer = (event: PointerEvent) => {
      if (event.pointerType === 'mouse') scene?.setPointer((event.clientX / window.innerWidth) * 2 - 1, (event.clientY / window.innerHeight) * 2 - 1)
    }
    const seen = new IntersectionObserver(([entry]) => scene?.setVisible(entry.isIntersecting))

    async function start() {
      // The card faces are drawn once, so the fonts have to be ready first.
      const fonts = ['700 60px "Bricolage Grotesque"', '500 40px "IBM Plex Sans"', '700 90px "JetBrains Mono"']
      const ready = Promise.all(fonts.map((font) => document.fonts.load(font)))
      const timeout = new Promise((resolve) => window.setTimeout(resolve, 2500))
      const [{ createLedgerScene }] = await Promise.all([import('./ledgerScene'), Promise.race([ready, timeout])])
      if (stopped) return
      scene = createLedgerScene(canvas!, () => setLive(false))
      seen.observe(stage!)
      onScroll()
      window.addEventListener('scroll', onScroll, { passive: true })
      window.addEventListener('pointermove', onPointer, { passive: true })
      setLive(true)
    }
    start().catch(() => {
      // No 3D on this device: the still picture stays.
    })

    return () => {
      stopped = true
      seen.disconnect()
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('pointermove', onPointer)
      scene?.dispose()
    }
  }, [])

  return (
    <div ref={stageRef} className={`story-stage ${live ? 'is-live' : ''}`} aria-hidden="true">
      <canvas ref={canvasRef} className="story-canvas" />
      <div className="story-still">
        {STILL_CARDS.map((card) => (
          <div key={card.detail} className="story-still-card">
            <strong>{card.title}</strong>
            <span className="font-mono">{card.detail}</span>
            <b className="font-mono tabular-nums">{card.amount}</b>
            <i className={`status-pill status-${card.tone}`}>{card.status}</i>
          </div>
        ))}
      </div>
    </div>
  )
}
