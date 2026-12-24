import type { ReactNode } from 'react'

interface CardProps {
  children: ReactNode
  className?: string
}

export function Card({ children, className = '' }: CardProps) {
  return (
    <section
      className={[
        'bg-[var(--color-surface)] border border-[var(--color-border)]',
        'min-w-0 rounded-2xl shadow-[var(--shadow-card)]',
        className,
      ].join(' ')}
    >
      {children}
    </section>
  )
}
