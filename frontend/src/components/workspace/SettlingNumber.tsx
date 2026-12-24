import { useEffect, useState } from 'react'
import { currentMotion } from '../../lib/motionPreference'

const DURATION_MS = 450

/** Counts to its value once when it first appears; later changes apply directly. */
export function SettlingNumber({ value, format }: { value: number; format: (value: number) => string }) {
  const [progress, setProgress] = useState(() =>
    currentMotion() === 'reduced' ? 1 : 0,
  )
  const settled = progress >= 1

  useEffect(() => {
    if (settled) return
    let frame = 0
    let start: number | null = null
    const tick = (now: number) => {
      start ??= now
      const elapsed = Math.min((now - start) / DURATION_MS, 1)
      setProgress(1 - (1 - elapsed) ** 3)
      if (elapsed < 1) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [settled])

  return (
    <>
      <span aria-hidden="true">{format(settled ? value : Math.round(value * progress))}</span>
      <span className="sr-only">{format(value)}</span>
    </>
  )
}
