import { useSyncExternalStore } from 'react'

export type Motion = 'full' | 'reduced'

const KEY = 'paypulse.motion'
const listeners = new Set<() => void>()
const system = window.matchMedia?.('(prefers-reduced-motion: reduce)')

function chosen(): Motion | null {
  try {
    const saved = window.localStorage.getItem(KEY)
    return saved === 'full' || saved === 'reduced' ? saved : null
  } catch {
    return null
  }
}

/** The visitor's own choice wins; otherwise the computer's setting does. */
export function currentMotion(): Motion {
  return chosen() ?? (system?.matches ? 'reduced' : 'full')
}

/** The styles read this attribute, so one place decides for the CSS, the 3D and the scrolling. */
export function applyMotion() {
  document.documentElement.dataset.motion = currentMotion()
  listeners.forEach((tell) => tell())
}

export function chooseMotion(motion: Motion) {
  try {
    window.localStorage.setItem(KEY, motion)
  } catch {
    // Storage may be blocked: nothing to remember, so the computer's setting stays.
  }
  applyMotion()
}

system?.addEventListener?.('change', applyMotion)

function subscribe(tell: () => void) {
  listeners.add(tell)
  return () => {
    listeners.delete(tell)
  }
}

export function useMotion() {
  return useSyncExternalStore(subscribe, currentMotion)
}
