import { useId } from 'react'

const TILE = 'M34 6H96L122 32V96A26 26 0 0 1 96 122H32A26 26 0 0 1 6 96V32A26 26 0 0 1 32 6Z'

/** The PayPulse logo tile. Decorative: always sits beside the written name or a labelled link. */
export function PayPulseMark({ size = 34 }: { size?: number }) {
  const id = useId().replace(/[^\w-]/g, '')
  return (
    <svg className="brand-mark-svg" width={size} height={size} viewBox="0 0 128 128" aria-hidden="true">
      <defs>
        <linearGradient id={`${id}tile`} x1="12" y1="8" x2="116" y2="122" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#24201D" />
          <stop offset="0.5" stopColor="#171412" />
          <stop offset="1" stopColor="#0B0908" />
        </linearGradient>
        <radialGradient id={`${id}glow`} cx="104" cy="106" r="68" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#10B981" stopOpacity="0.24" />
          <stop offset="0.55" stopColor="#10B981" stopOpacity="0.07" />
          <stop offset="1" stopColor="#10B981" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`${id}ink`} x1="34" y1="24" x2="92" y2="104" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#6EE7B7" />
          <stop offset="0.5" stopColor="#10B981" />
          <stop offset="1" stopColor="#047857" />
        </linearGradient>
        <linearGradient id={`${id}edge`} x1="10" y1="10" x2="104" y2="118" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#34D399" stopOpacity="0.6" />
          <stop offset="0.45" stopColor="#34D399" stopOpacity="0.12" />
          <stop offset="1" stopColor="#34D399" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={TILE} fill={`url(#${id}tile)`} />
      <path d={TILE} fill={`url(#${id}glow)`} stroke={`url(#${id}edge)`} strokeWidth="1.5" />
      <circle cx="64" cy="64" r="48" fill="none" stroke="#10B981" strokeOpacity="0.09" strokeWidth="2" />
      <path d="M36 98V30H62C80 30 92 39 92 51C92 63 80 72 62 72H36" fill="none" stroke={`url(#${id}ink)`} strokeWidth="15" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M50 51H58L62 43L68 59L72 49H80" fill="none" stroke="#ECFDF5" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}
