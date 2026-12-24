import { useRef, type PointerEvent, type ReactNode } from 'react'

/** Magnifies whatever is under the pointer. The enlarged copy is a picture only, hidden from screen readers and the keyboard. */
export function Lens({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement | null>(null)

  function onPointerMove(event: PointerEvent) {
    const lens = ref.current
    if (!lens || event.pointerType === 'touch') return
    const box = lens.getBoundingClientRect()
    lens.style.setProperty('--lens-x', `${((event.clientX - box.left) / box.width) * 100}%`)
    lens.style.setProperty('--lens-y', `${((event.clientY - box.top) / box.height) * 100}%`)
    lens.classList.add('is-on')
  }

  return (
    <div ref={ref} className="lens" onPointerMove={onPointerMove} onPointerLeave={() => ref.current?.classList.remove('is-on')}>
      {children}
      <div className="lens-glass" aria-hidden="true" inert>
        <div className="lens-zoom">{children}</div>
      </div>
    </div>
  )
}
