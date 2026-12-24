import { useEffect, useState } from 'react'
import { apiClient, loadConnectionSettings } from '../../lib/api'
import { workspaceApi } from '../../lib/workspaceApi'
import type { HealthResponse, RootInfoResponse } from '../../types/api'
import type { ProvidersResponse } from '../../types/workspace'
import { DEFAULT_PUBLIC_PROVIDERS, type PublicProviderView, type ProviderStatus } from './publicStatus'

interface PublicStatusState {
  loading: boolean
  error: string | null
  providers: PublicProviderView[]
  root: RootInfoResponse | null
  health: HealthResponse | null
  checkedAt: Date | null
}

function pickWhatsappStatus(health: HealthResponse | null, root: RootInfoResponse | null): { status: ProviderStatus; detail: string } {
  const configured = health?.whatsapp_configured ?? root?.whatsapp_configured
  if (configured === true) {
    const provider = health?.whatsapp_provider ?? root?.whatsapp_provider ?? 'configured provider'
    return { status: 'configured', detail: `Backend reports WhatsApp provider configured (${String(provider)}). Live delivery still depends on runtime credentials, webhook, and approval flow.` }
  }
  if (configured === false) {
    return { status: 'not_configured', detail: 'Backend reports WhatsApp is not configured.' }
  }
  return { status: 'unavailable', detail: 'WhatsApp configuration status could not be confirmed from the backend.' }
}

function pickGeminiStatus(health: HealthResponse | null, root: RootInfoResponse | null): { status: ProviderStatus; detail: string } {
  const configured = health?.llm_configured ?? root?.llm_configured
  const provider = (health?.llm_provider ?? root?.llm_provider ?? '').toLowerCase()
  const model = health?.llm_model ?? root?.llm_model
  if (configured === true) {
    const isGemini = provider.includes('gemini') || provider.includes('google')
    if (isGemini) {
      return { status: 'configured', detail: `Backend reports Gemini/Google AI configured${model ? ` (${model})` : ''}.` }
    }
    return { status: 'configured', detail: `Backend reports an AI provider configured${provider ? ` (${provider}${model ? ` / ${model}` : ''})` : ''}. Gemini specifically is not confirmed by this response.` }
  }
  if (configured === false) {
    return { status: 'not_configured', detail: 'Backend reports no LLM provider is configured.' }
  }
  return { status: 'unavailable', detail: 'AI provider status could not be confirmed from the backend.' }
}

function pickGreenApiStatus(health: HealthResponse | null, root: RootInfoResponse | null): { status: ProviderStatus; detail: string } {
  const configured = health?.whatsapp_configured ?? root?.whatsapp_configured
  const provider = (health?.whatsapp_provider ?? root?.whatsapp_provider ?? '').toLowerCase()
  if (configured === true && provider.includes('green')) {
    return { status: 'configured', detail: 'Backend reports Green-API as the configured WhatsApp provider.' }
  }
  if (configured === true && provider) {
    return { status: 'not_configured', detail: `Backend reports a different WhatsApp provider (${provider}); Green-API is not the active rail.` }
  }
  if (configured === false) {
    return { status: 'not_configured', detail: 'Backend reports Green-API/WhatsApp is not configured.' }
  }
  return { status: 'unavailable', detail: 'Green-API status could not be confirmed from the backend.' }
}

function pickGoogleStatus(providers: ProvidersResponse | null, providerError: string | null): { status: ProviderStatus; detail: string } {
  if (providers?.google) {
    if (providers.google.enabled) {
      return { status: 'configured', detail: 'Backend reports Google OAuth provider is enabled.' }
    }
    return { status: 'not_configured', detail: 'Backend reports Google OAuth is not enabled.' }
  }
  if (providerError) {
    return { status: 'unavailable', detail: `Google OAuth status unavailable (${providerError}).` }
  }
  return { status: 'unavailable', detail: 'Google OAuth status could not be confirmed from the backend.' }
}

function pickGmailStatus(health: HealthResponse | null, root: RootInfoResponse | null, providers: ProvidersResponse | null): { status: ProviderStatus; detail: string } {
  // No dedicated Gmail field exists in current backend contracts; be honest.
  if (providers?.google?.enabled) {
    return { status: 'unknown', detail: 'Google OAuth is enabled, but the backend does not expose a dedicated Gmail fallback status. Treat Gmail fallback as unconfirmed.' }
  }
  if (health || root || providers) {
    return { status: 'not_configured', detail: 'No dedicated Gmail fallback status is exposed by the backend; Gmail is not confirmed as configured.' }
  }
  return { status: 'unavailable', detail: 'Gmail fallback status could not be confirmed from the backend.' }
}

export function usePublicProviderStatus(): PublicStatusState {
  const [state, setState] = useState<PublicStatusState>({
    loading: true,
    error: null,
    providers: DEFAULT_PUBLIC_PROVIDERS,
    root: null,
    health: null,
    checkedAt: null,
  })

  useEffect(() => {
    let active = true
    const settings = loadConnectionSettings()

    async function load() {
      const [providerRes, rootRes, healthRes] = await Promise.allSettled([
        workspaceApi.getProviders(settings),
        apiClient.getRootInfo(settings),
        apiClient.getHealth(settings),
      ])

      if (!active) return

      const providers = providerRes.status === 'fulfilled' ? providerRes.value : null
      const root = rootRes.status === 'fulfilled' ? rootRes.value : null
      const health = healthRes.status === 'fulfilled' ? healthRes.value : null
      const providerError = providerRes.status === 'rejected' ? (providerRes.reason instanceof Error ? providerRes.reason.message : 'request failed') : null
      const globalError =
        !providers && !root && !health
          ? 'Unable to reach the backend. Live integration status is unavailable.'
          : null

      const google = pickGoogleStatus(providers, providerError)
      const whatsapp = pickWhatsappStatus(health, root)
      const gemini = pickGeminiStatus(health, root)
      const gmail = pickGmailStatus(health, root, providers)
      const greenApi = pickGreenApiStatus(health, root)

      const next: PublicProviderView[] = [
        { name: 'google', label: 'Google OAuth', ...google, source: providers ? 'providers' : 'none' },
        { name: 'whatsapp', label: 'WhatsApp delivery', ...whatsapp, source: health || root ? 'health' : 'none' },
        { name: 'gemini', label: 'Gemini / AI drafting', ...gemini, source: health || root ? 'health' : 'none' },
        { name: 'gmail', label: 'Gmail fallback', ...gmail, source: health || root || providers ? 'health' : 'none' },
        { name: 'green_api', label: 'Green-API rail', ...greenApi, source: health || root ? 'health' : 'none' },
      ]

      setState({
        loading: false,
        error: globalError,
        providers: next,
        root,
        health,
        checkedAt: new Date(),
      })
    }

    void load()
    return () => {
      active = false
    }
  }, [])

  return state
}
