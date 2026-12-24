import { useRef, type PointerEvent } from 'react'

const MAX_LEAN = 9

/** A picture of the workspace being made. It fills in as the visitor types and leans towards the mouse. */
export function WorkspacePreview({ company, person, currency }: { company: string; person: string; currency: string }) {
  const ref = useRef<HTMLDivElement | null>(null)

  function lean(event: PointerEvent) {
    const box = ref.current?.getBoundingClientRect()
    if (!box || event.pointerType !== 'mouse') return
    const x = ((event.clientX - box.left) / box.width) * 2 - 1
    const y = ((event.clientY - box.top) / box.height) * 2 - 1
    ref.current!.style.setProperty('--lean-x', `${-y * MAX_LEAN}deg`)
    ref.current!.style.setProperty('--lean-y', `${x * MAX_LEAN}deg`)
  }
  function settle() {
    ref.current?.style.removeProperty('--lean-x')
    ref.current?.style.removeProperty('--lean-y')
  }

  return (
    <div ref={ref} className="ws-preview" aria-hidden="true" onPointerMove={lean} onPointerLeave={settle}>
      <div className="ws-preview-body">
        <div className="ws-preview-card is-back" />
        <div className="ws-preview-card is-middle" />
        <div className="ws-preview-card is-front">
          <strong key={company ? 'named' : 'blank'}>{company || 'Your company'}</strong>
          <span>{person ? `${person}, owner` : 'Your private workspace'}</span>
          <dl>
            <div><dt>Due today</dt><dd className="font-mono tabular-nums">{currency} 0</dd></div>
            <div><dt>Borrowers</dt><dd className="font-mono tabular-nums">0</dd></div>
            <div><dt>To approve</dt><dd className="font-mono tabular-nums">0</dd></div>
          </dl>
        </div>
      </div>
    </div>
  )
}
