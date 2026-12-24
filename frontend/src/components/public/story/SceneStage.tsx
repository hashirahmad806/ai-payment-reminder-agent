import { useEffect, useRef, useState } from 'react'
import { useMotion } from '../../../lib/motionPreference'
import type { CardFace } from './cardArt'
import type { LiveScene, SceneBuild } from './stage3d'
import { storyPosition } from './timeline'

const FONTS = ['700 60px "Bricolage Grotesque"', '500 40px "IBM Plex Sans"', '700 90px "JetBrains Mono"']
const FONT_WAIT_MS = 2500

function canShow3D() {
  if (typeof WebGL2RenderingContext === 'undefined') return false
  return !(navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData
}

/**
 * The moving picture behind a page's words. It is decoration: the words beside it
 * say the same thing. The still cards show until the 3D is ready, or instead of it.
 * `load` must be the same function on every render.
 */
export function SceneStage({ load, pick = 0, still }: { load: () => Promise<{ build: SceneBuild }>; pick?: number; still: CardFace[] }) {
  const stageRef = useRef<HTMLDivElement | null>(null)
  const canvasHostRef = useRef<HTMLDivElement | null>(null)
  const sceneRef = useRef<LiveScene | null>(null)
  const pickRef = useRef(pick)
  const [live, setLive] = useState(false)
  const motion = useMotion()

  useEffect(() => {
    pickRef.current = pick
    sceneRef.current?.setPick(pick)
  }, [pick])

  useEffect(() => {
    const stage = stageRef.current
    const host = canvasHostRef.current
    const story = stage?.parentElement
    if (!stage || !host || !story || motion === 'reduced' || !canShow3D()) return
    let stopped = false
    // A canvas cannot be reused once its 3D has been taken down, so each start gets its own.
    const canvas = document.createElement('canvas')
    canvas.className = 'story-canvas'
    host.append(canvas)

    const onScroll = () => sceneRef.current?.setStory(storyPosition(story.getBoundingClientRect().top, stage.clientHeight))
    const onPointer = (event: PointerEvent) => {
      if (event.pointerType === 'mouse') sceneRef.current?.setPointer((event.clientX / window.innerWidth) * 2 - 1, (event.clientY / window.innerHeight) * 2 - 1)
    }
    const seen = new IntersectionObserver(([entry]) => sceneRef.current?.setVisible(entry.isIntersecting))

    async function start() {
      // The card faces are drawn once, so the fonts have to be ready first.
      const ready = Promise.all(FONTS.map((font) => document.fonts.load(font)))
      const timeout = new Promise((resolve) => window.setTimeout(resolve, FONT_WAIT_MS))
      const [{ createStage }, { build }] = await Promise.all([import('./stage3d'), load(), Promise.race([ready, timeout])])
      if (stopped) return
      const scene = createStage(canvas, build, () => setLive(false))
      sceneRef.current = scene
      scene.setPick(pickRef.current)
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
      sceneRef.current?.dispose()
      sceneRef.current = null
      canvas.remove()
      setLive(false)
    }
  }, [load, motion])

  return (
    <div ref={stageRef} className={`story-stage ${live ? 'is-live' : ''}`} aria-hidden="true">
      <div ref={canvasHostRef} className="story-canvas-host" />
      <div className="story-still">
        {still.map((card) => (
          <div key={card.detail} className="story-still-card">
            <strong>{card.title}</strong>
            <span className="font-mono">{card.detail}</span>
            <b className="font-mono tabular-nums">{card.amount}</b>
            <i className={`status-pill status-${card.tone === 'primary' ? 'emerald' : card.tone}`}>{card.status}</i>
          </div>
        ))}
      </div>
    </div>
  )
}
