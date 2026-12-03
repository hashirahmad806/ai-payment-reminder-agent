import type {
  AgentChatResponse,
  AgentStreamEvent,
  ApprovalResponse,
  ChatTurn,
  ConnectionSettings,
  CustomerRecord,
  DispatchSummaryResponse,
  DraftCreationResponse,
  DuePaymentItem,
  HealthResponse,
  PaymentRecord,
  ReminderHistoryItem,
  RootInfoResponse,
  SummaryReportResponse,
  SyncDeliveryResponse,
  WhatsAppStatusResponse,
} from '../types/api'

const STORAGE_URL_KEY = 'paypulse.apiBaseUrl'
const STORAGE_KEY_NAME = 'paypulse.apiKey'

export const DEFAULT_RENDER_API_URL = 'https://ai-payment-reminder-agent.onrender.com'

export function getDefaultBaseUrl(): string {
  const envUrl = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.trim()
  if (import.meta.env.DEV) {
    return '/api'
  }
  return (envUrl || DEFAULT_RENDER_API_URL).replace(/\/+$/, '')
}

export function loadConnectionSettings(): ConnectionSettings {
  const envKey = (import.meta.env.VITE_API_KEY as string | undefined)?.trim() || ''
  try {
    const savedUrl = window.localStorage.getItem(STORAGE_URL_KEY)?.trim()
    const savedKey = window.sessionStorage.getItem(STORAGE_KEY_NAME) ?? window.localStorage.getItem(STORAGE_KEY_NAME)
    return {
      baseUrl: (savedUrl || getDefaultBaseUrl()).replace(/\/+$/, ''),
      apiKey: (savedKey ?? envKey).trim(),
    }
  } catch {
    return {
      baseUrl: getDefaultBaseUrl(),
      apiKey: envKey,
    }
  }
}

export function saveConnectionSettings(settings: ConnectionSettings): ConnectionSettings {
  const cleaned: ConnectionSettings = {
    baseUrl: (settings.baseUrl.trim() || getDefaultBaseUrl()).replace(/\/+$/, ''),
    apiKey: settings.apiKey.trim(),
  }
  try {
    window.localStorage.setItem(STORAGE_URL_KEY, cleaned.baseUrl)
    if (cleaned.apiKey) {
      window.sessionStorage.setItem(STORAGE_KEY_NAME, cleaned.apiKey)
      window.localStorage.removeItem(STORAGE_KEY_NAME)
    } else {
      window.sessionStorage.removeItem(STORAGE_KEY_NAME)
      window.localStorage.removeItem(STORAGE_KEY_NAME)
    }
  } catch {
    // Ignore storage quota errors in restricted browser contexts
  }
  return cleaned
}

export class ApiError extends Error {
  status: number
  detail: string

  constructor(status: number, detail: string) {
    super(detail)
    this.name = 'ApiError'
    this.status = status
    this.detail = detail
  }
}

async function requestJson<T>(
  settings: ConnectionSettings,
  path: string,
  init: RequestInit = {},
): Promise<T> {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`
  const url = `${settings.baseUrl}${normalizedPath}`

  const headers = new Headers(init.headers)
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }
  if (settings.apiKey) {
    headers.set('X-API-Key', settings.apiKey)
  }

  let response: Response
  try {
    response = await fetch(url, {
      ...init,
      headers,
    })
  } catch {
    throw new ApiError(
      0,
      `Unable to reach ${settings.baseUrl}. Render free services may take up to 30s to wake, or check CORS / network connectivity.`,
    )
  }

  const rawText = await response.text()
  let parsed: Record<string, unknown> | null = null
  if (rawText) {
    try {
      parsed = JSON.parse(rawText) as Record<string, unknown>
    } catch {
      parsed = null
    }
  }

  if (!response.ok) {
    const detail =
      (parsed && typeof parsed.detail === 'string' && parsed.detail) ||
      response.statusText ||
      `Request failed with status ${response.status}`
    throw new ApiError(response.status, detail)
  }

  return (parsed ?? {}) as T
}

export const apiClient = {
  getRootInfo(settings: ConnectionSettings): Promise<RootInfoResponse> {
    return requestJson<RootInfoResponse>(settings, '/')
  },

  getHealth(settings: ConnectionSettings): Promise<HealthResponse> {
    return requestJson<HealthResponse>(settings, '/health')
  },

  getSummaryReport(settings: ConnectionSettings): Promise<SummaryReportResponse> {
    return requestJson<SummaryReportResponse>(settings, '/reports/summary')
  },

  getCustomers(
    settings: ConnectionSettings,
    q = '',
  ): Promise<{ query: string; count: number; customers: CustomerRecord[] }> {
    const qs = q.trim() ? `?q=${encodeURIComponent(q.trim())}` : ''
    return requestJson(settings, `/customers${qs}`)
  },

  getCustomerPayments(
    settings: ConnectionSettings,
    customerId: string,
  ): Promise<{ customer: CustomerRecord; count: number; payments: PaymentRecord[] }> {
    return requestJson(settings, `/customers/${encodeURIComponent(customerId)}/payments`)
  },

  getPayments(
    settings: ConnectionSettings,
    status: 'all' | 'pending' | 'overdue' | 'paid' = 'all',
  ): Promise<{
    status: string
    count: number
    total_outstanding_amount: number
    payments: PaymentRecord[]
  }> {
    return requestJson(settings, `/payments?status=${encodeURIComponent(status)}`)
  },

  getDuePayments(
    settings: ConnectionSettings,
    reminderType: 'all' | 'overdue' | 'due_today' | 'upcoming' = 'all',
    upcomingDays = 3,
  ): Promise<{
    reminder_type: string
    count: number
    eligible_payments: DuePaymentItem[]
  }> {
    const params = new URLSearchParams({
      reminder_type: reminderType,
      upcoming_days: String(upcomingDays),
    })
    return requestJson(settings, `/payments/due?${params.toString()}`)
  },

  createPendingDrafts(
    settings: ConnectionSettings,
    upcomingDays = 3,
  ): Promise<DraftCreationResponse> {
    return requestJson<DraftCreationResponse>(settings, '/reminders/drafts', {
      method: 'POST',
      body: JSON.stringify({ upcoming_days: upcomingDays }),
    })
  },

  getReminders(
    settings: ConnectionSettings,
    options: {
      status?: string
      customerId?: string
      limit?: number
      includeMessage?: boolean
    } = {},
  ): Promise<{ status: string; count: number; reminders: ReminderHistoryItem[] }> {
    const params = new URLSearchParams({
      status: options.status || 'all',
      limit: String(options.limit ?? 100),
      include_message: String(options.includeMessage ?? true),
    })
    if (options.customerId) {
      params.set('customer_id', options.customerId)
    }
    return requestJson(settings, `/reminders?${params.toString()}`)
  },

  submitApproval(
    settings: ConnectionSettings,
    reminderId: number,
    payload: {
      decision: 'approved' | 'rejected'
      reviewer_confirmed: boolean
      allow_retry_failed?: boolean
      allow_retry_unconfirmed?: boolean
    },
  ): Promise<ApprovalResponse> {
    return requestJson<ApprovalResponse>(
      settings,
      `/reminders/${reminderId}/approval`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
    )
  },

  getWhatsAppStatus(
    settings: ConnectionSettings,
    includeLive = true,
  ): Promise<WhatsAppStatusResponse> {
    return requestJson<WhatsAppStatusResponse>(
      settings,
      `/whatsapp/status?include_live=${includeLive ? 'true' : 'false'}`,
    )
  },

  syncDeliveryStatuses(
    settings: ConnectionSettings,
    minutes = 1440,
  ): Promise<SyncDeliveryResponse> {
    return requestJson<SyncDeliveryResponse>(
      settings,
      `/reminders/sync-delivery?minutes=${minutes}`,
      { method: 'POST' },
    )
  },

  sendReminders(
    settings: ConnectionSettings,
    payload: {
      dry_run: boolean
      reminder_id?: number | null
      template_name?: string | null
      language_code?: string
    },
  ): Promise<DispatchSummaryResponse> {
    return requestJson<DispatchSummaryResponse>(settings, '/reminders/send', {
      method: 'POST',
      body: JSON.stringify(payload),
    })
  },

  sendAgentChat(
    settings: ConnectionSettings,
    payload: {
      instruction: string
      history?: ChatTurn[]
      thread_id?: string
    },
  ): Promise<AgentChatResponse> {
    return requestJson<AgentChatResponse>(settings, '/agent/chat', {
      method: 'POST',
      body: JSON.stringify(payload),
    })
  },

  async streamAgentChat(
    settings: ConnectionSettings,
    payload: {
      instruction: string
      history?: ChatTurn[]
      thread_id?: string
    },
    onEvent: (event: AgentStreamEvent) => void,
    signal?: AbortSignal,
  ): Promise<void> {
    const url = `${settings.baseUrl}/agent/chat/stream`
    const headers = new Headers({
      'Content-Type': 'application/json',
      Accept: 'text/event-stream',
    })
    if (settings.apiKey) {
      headers.set('X-API-Key', settings.apiKey)
    }

    let response: Response
    try {
      response = await fetch(url, {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
        signal,
      })
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        throw err
      }
      throw new ApiError(
        0,
        `Unable to reach ${settings.baseUrl}. Render free services may take up to 30s to wake, or check CORS / network connectivity.`,
      )
    }

    if (response.status === 404 || response.status === 405) {
      throw new StreamUnsupportedError('Streaming endpoint is not deployed on this backend yet.')
    }

    if (!response.ok) {
      const text = await response.text()
      let detail = response.statusText || `Request failed with status ${response.status}`
      if (text) {
        try {
          const parsed = JSON.parse(text) as { detail?: string }
          if (typeof parsed.detail === 'string') {
            detail = parsed.detail
          }
        } catch {
          // Keep HTTP statusText fallback
        }
      }
      throw new ApiError(response.status, detail)
    }

    if (!response.body) {
      throw new StreamUnsupportedError('ReadableStream is unavailable in this browser.')
    }

    const reader = response.body.getReader()
    const decoder = new TextDecoder()
    let buffer = ''

    const flushFrame = (frame: string) => {
      const dataLines = frame
        .split('\n')
        .filter((line) => line.startsWith('data:'))
        .map((line) => line.slice(5).trimStart())
      if (dataLines.length === 0) return

      const rawJson = dataLines.join('\n').trim()
      if (!rawJson) return
      const parsed = JSON.parse(rawJson) as AgentStreamEvent
      if (parsed.type === 'error') {
        throw new ApiError(parsed.status ?? 500, parsed.detail)
      }
      onEvent(parsed)
    }

    while (true) {
      const { value, done } = await reader.read()
      if (done) break
      buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, '\n')
      const frames = buffer.split('\n\n')
      buffer = frames.pop() ?? ''
      for (const frame of frames) {
        flushFrame(frame)
      }
    }

    if (buffer.trim()) {
      flushFrame(buffer.replace(/\r\n/g, '\n'))
    }
  },
}

export class StreamUnsupportedError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'StreamUnsupportedError'
  }
}
