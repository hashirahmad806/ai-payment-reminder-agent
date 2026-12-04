interface BrandMarkProps {
  className?: string
}

export function BrandMark({ className = '' }: BrandMarkProps) {
  return <img src="/favicon.svg" alt="" aria-hidden="true" className={className} />
}
