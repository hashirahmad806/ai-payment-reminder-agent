import { Pause, Play } from '@phosphor-icons/react'
import { chooseMotion, useMotion } from '../../lib/motionPreference'

export function MotionToggle({ className = '' }: { className?: string }) {
  const motion = useMotion()
  const playing = motion === 'full'
  return (
    <button type="button" className={`motion-toggle ${playing ? '' : 'is-off'} ${className}`} onClick={() => chooseMotion(playing ? 'reduced' : 'full')}>
      {playing ? <Pause size={15} weight="fill" aria-hidden="true" /> : <Play size={15} weight="fill" aria-hidden="true" />}
      <span>{playing ? 'Stop animations' : 'Play animations'}</span>
    </button>
  )
}
