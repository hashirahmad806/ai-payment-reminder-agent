import { useEffect, useState } from 'react'

const STEP_MS = 30

/** Shows live text at a steady reading pace, however unevenly it arrives. */
export function useTypedText(text: string, live: boolean): string {
  const [shown, setShown] = useState(0)
  const typing = live && document.documentElement.dataset.motion !== 'reduced'
  const behind = typing && shown < text.length

  useEffect(() => {
    if (!behind) return
    // The further behind, the bigger the step, so a long answer never drags.
    const timer = setTimeout(() => setShown((count) => count + Math.max(2, Math.ceil((text.length - count) / 30))), STEP_MS)
    return () => clearTimeout(timer)
  }, [behind, shown, text])

  return typing ? text.slice(0, shown) : text
}
