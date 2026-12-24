import Lenis from 'lenis'
import { useEffect, useRef, type MouseEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { currentMotion, useMotion } from './motionPreference'

export function prefersReducedMotion() {
  return currentMotion() === 'reduced'
}

/** Marks an element as revealed the first time it is on screen, or already scrolled past. */
export function useReveal<T extends HTMLElement>() {
  const ref = useRef<T | null>(null)
  useEffect(() => {
    const element = ref.current
    if (!element) return
    if (!('IntersectionObserver' in window)) {
      element.classList.add('revealed')
      return
    }
    // The huge top margin counts everything above the screen as visible, so a jump
    // or a fast scroll never leaves a section hidden.
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return
        element.classList.add('revealed')
        observer.disconnect()
      },
      { rootMargin: '100000px 0px 80px 0px' },
    )
    observer.observe(element)
    return () => observer.disconnect()
  }, [])
  return ref
}

/** Eases mouse-wheel scrolling. Touch, keyboard and reduced-motion users keep the browser's own scrolling. */
export function useSmoothScroll(pathname: string) {
  const motion = useMotion()
  useEffect(() => {
    if (motion === 'reduced') return
    const lenis = new Lenis({ autoRaf: true, anchors: true, lerp: 0.12 })
    // A new page starts from its own position, never from the last page's movement.
    return () => lenis.destroy()
  }, [pathname, motion])
}

const FILL = '.btn-pill, .btn-secondary-link, .fill-hover'
const TILT = '.flint-problem-card, .flint-plan-card'
const MAX_TILT = 5
const SPOTLIGHT = '.bento-asymmetric > *, .flint-plan-card'

/** Hover fills grow from the edge the pointer crossed; proof tiles are lit under the pointer; cards lean towards it. */
export function usePointerEffects() {
  useEffect(() => {
    const onOver = (event: PointerEvent) => {
      const target = (event.target as Element).closest?.<HTMLElement>(FILL)
      if (!target || target.contains(event.relatedTarget as Node | null)) return
      const box = target.getBoundingClientRect()
      const x = (event.clientX - box.left) / box.width
      const y = (event.clientY - box.top) / box.height
      const [origin] = (
        [['left center', x], ['right center', 1 - x], ['center top', y], ['center bottom', 1 - y]] as const
      ).reduce((best, side) => (side[1] < best[1] ? side : best))
      target.style.setProperty('--hover-origin', origin)
    }
    let leaning: HTMLElement | null = null
    const lean = (event: PointerEvent) => {
      const card = event.pointerType === 'mouse' ? (event.target as Element).closest?.<HTMLElement>(TILT) ?? null : null
      if (leaning && leaning !== card) leaning.style.setProperty('--tilt', '0deg')
      leaning = card
      if (!card || prefersReducedMotion()) return
      const box = card.getBoundingClientRect()
      const x = ((event.clientX - box.left) / box.width) * 2 - 1
      const y = ((event.clientY - box.top) / box.height) * 2 - 1
      card.style.setProperty('--tilt-x', String(-y))
      card.style.setProperty('--tilt-y', String(x))
      card.style.setProperty('--tilt', `${Math.min(1, Math.hypot(x, y)) * MAX_TILT}deg`)
    }
    const onMove = (event: PointerEvent) => {
      lean(event)
      const target = (event.target as Element).closest?.<HTMLElement>(SPOTLIGHT)
      if (!target) return
      const box = target.getBoundingClientRect()
      target.style.setProperty('--spot-x', `${event.clientX - box.left}px`)
      target.style.setProperty('--spot-y', `${event.clientY - box.top}px`)
    }
    document.addEventListener('pointerover', onOver, { passive: true })
    document.addEventListener('pointermove', onMove, { passive: true })
    return () => {
      document.removeEventListener('pointerover', onOver)
      document.removeEventListener('pointermove', onMove)
    }
  }, [])
}

const CURTAIN_COVERED_MS = 260

/** Plays the curtain over a page change: the new page is swapped in while the screen is covered. */
export function usePageCurtain() {
  const curtainRef = useRef<HTMLDivElement | null>(null)
  const navigate = useNavigate()
  const timer = useRef(0)
  useEffect(() => () => window.clearTimeout(timer.current), [])

  function onClickCapture(event: MouseEvent) {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    const link = (event.target as Element).closest('a')
    const curtain = curtainRef.current
    if (!link || !curtain || link.target || link.origin !== window.location.origin) return
    if (link.pathname === window.location.pathname || prefersReducedMotion()) return
    // The router skips links whose click was already handled.
    event.preventDefault()
    curtain.classList.remove('is-active')
    void curtain.offsetWidth
    curtain.classList.add('is-active')
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => navigate(link.pathname + link.search + link.hash), CURTAIN_COVERED_MS)
  }

  return { curtainRef, onClickCapture }
}
