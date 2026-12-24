import { CircleNotch } from '@phosphor-icons/react'
import type { ButtonHTMLAttributes, ReactNode } from 'react'

export type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'ghost'
export type ButtonSize = 'sm' | 'md' | 'lg'

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant
  size?: ButtonSize
  loading?: boolean
  icon?: ReactNode
  trailingIcon?: ReactNode
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'bg-[var(--color-primary-strong)] text-[var(--color-on-primary)] border border-transparent hover:bg-[var(--color-primary-strong-hover)] shadow-[0_8px_18px_-10px_var(--color-primary)]',
  secondary:
    'bg-[var(--color-surface)] text-[var(--color-ink)] border border-[var(--color-border)] hover:bg-[var(--color-surface-subtle)] hover:border-[var(--color-border-strong)]',
  danger:
    'bg-[var(--color-danger)] text-white border border-transparent hover:bg-[var(--color-danger-ink)] shadow-xs',
  ghost:
    'bg-transparent text-[var(--color-ink-secondary)] border border-transparent hover:bg-[var(--color-surface-subtle)] hover:text-[var(--color-ink)]',
}

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'min-h-9 px-3.5 text-xs gap-1.5',
  md: 'min-h-10 px-4.5 text-sm gap-2',
  lg: 'min-h-11 px-5.5 text-sm gap-2',
}

export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled,
  icon,
  trailingIcon,
  children,
  className = '',
  type = 'button',
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={[
        'inline-flex items-center justify-center rounded-full font-semibold whitespace-nowrap',
        'transition-[background-color,border-color,color,transform,opacity] duration-150 ease-out',
        'active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed disabled:active:scale-100',
        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-primary)]',
        VARIANT_CLASSES[variant],
        SIZE_CLASSES[size],
        className,
      ].join(' ')}
      {...props}
    >
      {loading ? (
        <CircleNotch size={15} weight="bold" className="animate-spin shrink-0" />
      ) : (
        icon && <span className="shrink-0 inline-flex items-center">{icon}</span>
      )}
      {children && <span>{children}</span>}
      {trailingIcon && !loading && (
        <span className="shrink-0 inline-flex items-center">{trailingIcon}</span>
      )}
    </button>
  )
}
