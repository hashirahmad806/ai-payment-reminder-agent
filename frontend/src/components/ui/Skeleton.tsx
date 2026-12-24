import type { CSSProperties } from 'react'

interface SkeletonProps {
  className?: string
  style?: CSSProperties
}

export function SkeletonBlock({ className = '', style }: SkeletonProps) {
  return (
    <div
      className={[
        'animate-pulse rounded-lg bg-slate-200/70',
        className,
      ].join(' ')}
      aria-hidden="true"
      style={style}
    />
  )
}

export function TableSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div className="p-6 space-y-3" aria-label="Loading records">
      {Array.from({ length: rows }).map((_, index) => (
        <div
          key={index}
          className="grid grid-cols-12 gap-4 items-center py-2.5 border-b border-[var(--color-border)]/60 last:border-b-0"
        >
          <SkeletonBlock className="col-span-4 h-5" />
          <SkeletonBlock className="col-span-2 h-4" />
          <SkeletonBlock className="col-span-2 h-4" />
          <SkeletonBlock className="col-span-2 h-5 rounded-full" />
          <SkeletonBlock className="col-span-2 h-8" />
        </div>
      ))}
    </div>
  )
}
