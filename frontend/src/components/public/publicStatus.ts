export type ProviderName = 'google' | 'whatsapp' | 'gemini' | 'gmail' | 'green_api'

export type ProviderStatus = 'connected' | 'configured' | 'not_configured' | 'unavailable' | 'unknown'

export interface PublicProviderView {
  name: ProviderName
  label: string
  status: ProviderStatus
  detail: string
  source: 'providers' | 'health' | 'root' | 'none'
}

export const DEFAULT_PUBLIC_PROVIDERS: PublicProviderView[] = [
  {
    name: 'google',
    label: 'Google OAuth',
    status: 'unknown',
    detail: 'Checking backend provider status…',
    source: 'none',
  },
  {
    name: 'whatsapp',
    label: 'WhatsApp delivery',
    status: 'unknown',
    detail: 'Checking backend provider status…',
    source: 'none',
  },
  {
    name: 'gemini',
    label: 'Gemini / AI drafting',
    status: 'unknown',
    detail: 'Checking backend provider status…',
    source: 'none',
  },
  {
    name: 'gmail',
    label: 'Gmail fallback',
    status: 'unknown',
    detail: 'Checking backend provider status…',
    source: 'none',
  },
  {
    name: 'green_api',
    label: 'Green-API rail',
    status: 'unknown',
    detail: 'Checking backend provider status…',
    source: 'none',
  },
]

export function statusLabel(status: ProviderStatus): string {
  switch (status) {
    case 'connected':
      return 'Connected'
    case 'configured':
      return 'Configured'
    case 'not_configured':
      return 'Not configured'
    case 'unavailable':
      return 'Status unavailable'
    case 'unknown':
    default:
      return 'Checking'
  }
}

export function statusTone(status: ProviderStatus): 'ok' | 'warn' | 'danger' | 'neutral' {
  switch (status) {
    case 'connected':
    case 'configured':
      return 'ok'
    case 'not_configured':
      return 'warn'
    case 'unavailable':
      return 'danger'
    default:
      return 'neutral'
  }
}
