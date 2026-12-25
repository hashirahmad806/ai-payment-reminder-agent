import { ApiError } from './api'
import type { ConnectionSettings } from '../types/api'
import type {
  ActivationDetails,
  ActivationLink,
  ClientCompany,
  PendingInvitation,
  AuditEvent,
  ImportedRow,
  ImportReadResult,
  ImportSaveResult,
  ImportValues,
  DispatchTotals,
  SurveyReadiness,
  WorkspaceSurvey,
  AuthResponse,
  InvitationResponse,
  MemberRecord,
  NewActivationLink,
  ProvidersResponse,
  RegisterPayload,
  SessionResponse,
  AgentConversation,
  AgentMessage,
  AgentStreamEvent,
  WorkspaceCreateResponse,
  WorkspaceCustomer,
  WorkspaceDetail,
  WorkspaceDetailResponse,
  WorkspaceDispatchSummary,
  WorkspaceDuePayment,
  CompanyConnections,
  WorkspaceIntegration,
  WorkspaceListResponse,
  WorkspacePayment,
  WorkspaceReminder,
  WorkspaceSummaryReport,
  WorkspaceWhatsAppStatus,
  AutoReminderSetting,
} from '../types/workspace'

export interface WorkspaceApiConfig extends ConnectionSettings {
  token?: string | null
}

function resolveUrl(config: WorkspaceApiConfig, path: string): string {
  const base = (config.baseUrl || '').replace(/\/+$/, '')
  return `${base}${path.startsWith('/') ? path : `/${path}`}`
}

/** The server lists rejected fields as [{ loc: ['body', 'email'], msg }]; name the first one. */
function invalidField(detail: unknown): string | null {
  const first = Array.isArray(detail) ? (detail[0] as { loc?: unknown[]; msg?: string } | undefined) : undefined
  const field = first?.loc?.at(-1)
  if (!first?.msg || typeof field !== 'string') return null
  return `Check the ${field.replaceAll('_', ' ')}: ${first.msg.charAt(0).toLowerCase()}${first.msg.slice(1).replace(/\.$/, '')}.`
}

const CHANGE_EVENT = 'paypulse:workspace-change'
const SESSION_EVENT = 'paypulse:session-ended'

/** Long enough for a sleeping server to wake up. */
export const REQUEST_TIMEOUT_MS = 90_000
const RETRY_DELAY_MS = 700

/** Calls back with the rejected token when the server says a session is no longer valid. */
export function onSessionEnded(callback: (token: string) => void): () => void {
  const listener = (event: Event) => callback((event as CustomEvent<string>).detail)
  window.addEventListener(SESSION_EVENT, listener)
  return () => window.removeEventListener(SESSION_EVENT, listener)
}

/** Calls back after any request that changed something has succeeded. Returns the unsubscribe function. */
export function onWorkspaceChange(callback: () => void): () => void {
  window.addEventListener(CHANGE_EVENT, callback)
  return () => window.removeEventListener(CHANGE_EVENT, callback)
}

function signOutIfRejected(config: WorkspaceApiConfig, status: number, detail: string) {
  // The shared access key also answers 401, but that does not end a person's session.
  if (status === 401 && config.token && !detail.includes('X-API-Key')) {
    window.dispatchEvent(new CustomEvent(SESSION_EVENT, { detail: config.token }))
  }
}

/** Reads a reply that arrives one JSON line at a time and ends with a 'done' line. */
async function streamRequest(
  config: WorkspaceApiConfig,
  path: string,
  payload: unknown,
  onEvent: (event: AgentStreamEvent) => void,
): Promise<void> {
  const headers = new Headers({ 'Content-Type': 'application/json' })
  if (config.token) headers.set('Authorization', `Bearer ${config.token}`)
  const lost = 'The connection dropped. The answer is still being written on the server.'
  let finished = false
  try {
    const response = await fetch(resolveUrl(config, path), { method: 'POST', headers, body: JSON.stringify(payload) })
    if (!response.ok || !response.body) {
      const body = (await response.json().catch(() => null)) as { detail?: unknown } | null
      const detail =
        (typeof body?.detail === 'string' && body.detail) ||
        invalidField(body?.detail) ||
        `Request failed with status ${response.status}`
      signOutIfRejected(config, response.status, detail)
      throw new ApiError(response.status, detail)
    }
    const reader = response.body.getReader()
    const decoder = new TextDecoder()
    let waiting = ''
    for (;;) {
      const { value, done } = await reader.read()
      waiting += decoder.decode(value, { stream: !done })
      const lines = waiting.split('\n')
      waiting = lines.pop() ?? ''
      for (const line of lines) {
        if (!line.trim()) continue
        const event = JSON.parse(line) as AgentStreamEvent
        finished = finished || event.type === 'done'
        onEvent(event)
      }
      if (done) break
    }
  } catch (caught) {
    if (caught instanceof ApiError) throw caught
    throw new ApiError(0, lost)
  }
  if (!finished) throw new ApiError(0, lost)
}

export async function workspaceRequest<T>(
  config: WorkspaceApiConfig,
  path: string,
  init: RequestInit = {},
): Promise<T> {
  const headers = new Headers(init.headers)
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }
  if (config.token) {
    headers.set('Authorization', `Bearer ${config.token}`)
  }

  const isRead = !init.method || init.method === 'GET'
  const attempt = async () => {
    const signal = AbortSignal.timeout(REQUEST_TIMEOUT_MS)
    const response = await fetch(resolveUrl(config, path), { signal, ...init, headers })
    return { response, raw: await response.text() }
  }

  let result: Awaited<ReturnType<typeof attempt>>
  try {
    // Only reads are repeated: repeating a change could apply it twice.
    result = await attempt().catch(async (caught: unknown) => {
      if (!isRead || (caught instanceof DOMException && caught.name === 'TimeoutError')) throw caught
      await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY_MS))
      return attempt()
    })
  } catch {
    throw new ApiError(
      0,
      isRead || !path.startsWith('/workspaces/')
        ? 'PayPulse could not reach the server. Check your connection and try again.'
        : 'The connection dropped before the server confirmed this. Check whether it went through before trying again.',
    )
  }
  const { response, raw } = result
  let body: Record<string, unknown> | null = null
  if (raw) {
    try {
      body = JSON.parse(raw) as Record<string, unknown>
    } catch {
      body = null
    }
  }

  if (!response.ok) {
    const detail =
      (body && typeof body.detail === 'string' && body.detail) ||
      invalidField(body?.detail) ||
      response.statusText ||
      `Request failed with status ${response.status}`
    signOutIfRejected(config, response.status, detail)
    throw new ApiError(response.status, detail)
  }

  if (!isRead) window.dispatchEvent(new Event(CHANGE_EVENT))
  return (body ?? {}) as T
}

function asArray<T>(value: unknown): T[] {
  return Array.isArray(value) ? (value as T[]) : []
}

const url = (companyId: string, suffix: string) =>
  `/workspaces/${encodeURIComponent(companyId)}${suffix}`

export const workspaceApi = {
  getProviders(config: WorkspaceApiConfig): Promise<ProvidersResponse> {
    return workspaceRequest<ProvidersResponse>(config, '/auth/providers')
  },

  /** Only the website owner's first sign-up sends the server key, and it is never stored. */
  register(config: WorkspaceApiConfig, payload: RegisterPayload, serverKey?: string): Promise<AuthResponse> {
    return workspaceRequest<AuthResponse>(config, '/auth/register', {
      method: 'POST',
      headers: serverKey ? { 'X-API-Key': serverKey } : undefined,
      body: JSON.stringify(payload),
    })
  },

  checkActivation(config: WorkspaceApiConfig, code: string): Promise<ActivationDetails> {
    return workspaceRequest<ActivationDetails>(config, '/auth/activation', {
      method: 'POST',
      body: JSON.stringify({ code }),
    })
  },

  listActivationLinks(config: WorkspaceApiConfig): Promise<{ links: ActivationLink[] }> {
    return workspaceRequest<{ links: ActivationLink[] }>(config, '/platform/activation-links')
  },

  createActivationLink(
    config: WorkspaceApiConfig,
    payload: { email: string; company_name?: string },
  ): Promise<NewActivationLink> {
    return workspaceRequest<NewActivationLink>(config, '/platform/activation-links', {
      method: 'POST',
      body: JSON.stringify(payload),
    })
  },

  cancelActivationLink(config: WorkspaceApiConfig, linkId: string): Promise<{ link: ActivationLink }> {
    return workspaceRequest<{ link: ActivationLink }>(
      config,
      `/platform/activation-links/${encodeURIComponent(linkId)}/cancel`,
      { method: 'POST' },
    )
  },

  listClients(config: WorkspaceApiConfig): Promise<{ clients: ClientCompany[] }> {
    return workspaceRequest<{ clients: ClientCompany[] }>(config, '/platform/clients')
  },

  updateClient(
    config: WorkspaceApiConfig,
    companyId: string,
    changes: { monthly_fee?: number | null; paid_until?: string | null; paused?: boolean },
  ): Promise<{ client: ClientCompany }> {
    return workspaceRequest<{ client: ClientCompany }>(config, `/platform/clients/${encodeURIComponent(companyId)}`, {
      method: 'PATCH',
      body: JSON.stringify(changes),
    })
  },

  recordPayment(config: WorkspaceApiConfig, companyId: string): Promise<{ client: ClientCompany }> {
    return workspaceRequest<{ client: ClientCompany }>(config, `/platform/clients/${encodeURIComponent(companyId)}/payments`, {
      method: 'POST',
    })
  },

  login(
    config: WorkspaceApiConfig,
    payload: { email: string; password: string },
  ): Promise<AuthResponse> {
    return workspaceRequest<AuthResponse>(config, '/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    })
  },

  google(
    config: WorkspaceApiConfig,
    payload: { id_token: string; invite_token?: string },
  ): Promise<AuthResponse> {
    return workspaceRequest<AuthResponse>(config, '/auth/google', {
      method: 'POST',
      body: JSON.stringify(payload),
    })
  },

  me(config: WorkspaceApiConfig): Promise<SessionResponse> {
    return workspaceRequest<SessionResponse>(config, '/auth/me')
  },

  logout(config: WorkspaceApiConfig): Promise<{ success: boolean }> {
    return workspaceRequest<{ success: boolean }>(config, '/auth/logout', {
      method: 'POST',
    })
  },

  acceptInvitation(
    config: WorkspaceApiConfig,
    inviteToken: string,
  ): Promise<{ workspace: WorkspaceDetail }> {
    return workspaceRequest<{ workspace: WorkspaceDetail }>(config, '/auth/invitations/accept', {
      method: 'POST',
      body: JSON.stringify({ invite_token: inviteToken }),
    })
  },

  async listWorkspaces(config: WorkspaceApiConfig): Promise<WorkspaceListResponse> {
    const response = await workspaceRequest<Record<string, unknown>>(config, '/workspaces')
    return { workspaces: asArray(response.workspaces ?? response) }
  },

  async createWorkspace(
    config: WorkspaceApiConfig,
    payload: { name: string; activation_code?: string; lending_type?: string; currency?: string },
  ): Promise<WorkspaceCreateResponse> {
    const response = await workspaceRequest<Record<string, unknown>>(config, '/workspaces', {
      method: 'POST',
      body: JSON.stringify(payload),
    })
    return { workspace: (response.workspace ?? response) as WorkspaceCreateResponse['workspace'] }
  },

  async getWorkspace(
    config: WorkspaceApiConfig,
    companyId: string,
  ): Promise<WorkspaceDetailResponse> {
    const response = await workspaceRequest<Record<string, unknown>>(
      config,
      url(companyId, ''),
    )
    return { workspace: (response.workspace ?? response) as WorkspaceDetail }
  },

  async updateWorkspace(
    config: WorkspaceApiConfig,
    companyId: string,
    payload: Record<string, unknown>,
  ): Promise<WorkspaceDetailResponse> {
    const response = await workspaceRequest<Record<string, unknown>>(
      config,
      url(companyId, ''),
      { method: 'PATCH', body: JSON.stringify(payload) },
    )
    return { workspace: (response.workspace ?? response) as WorkspaceDetail }
  },

  async listMembers(
    config: WorkspaceApiConfig,
    companyId: string,
  ): Promise<{ members: MemberRecord[] }> {
    const response = await workspaceRequest<Record<string, unknown>>(
      config,
      url(companyId, '/members'),
    )
    return { members: asArray(response.members ?? response) }
  },

  listInvitations(config: WorkspaceApiConfig, companyId: string): Promise<{ invitations: PendingInvitation[] }> {
    return workspaceRequest<{ invitations: PendingInvitation[] }>(config, url(companyId, '/invitations'))
  },

  cancelInvitation(config: WorkspaceApiConfig, companyId: string, invitationId: string): Promise<unknown> {
    return workspaceRequest(config, url(companyId, `/invitations/${encodeURIComponent(invitationId)}`), { method: 'DELETE' })
  },

  removeMember(config: WorkspaceApiConfig, companyId: string, userId: string): Promise<unknown> {
    return workspaceRequest(config, url(companyId, `/members/${encodeURIComponent(userId)}`), { method: 'DELETE' })
  },

  createInvitation(
    config: WorkspaceApiConfig,
    companyId: string,
    payload: { email: string; role: string },
  ): Promise<InvitationResponse> {
    return workspaceRequest<InvitationResponse>(config, url(companyId, '/invitations'), {
      method: 'POST',
      body: JSON.stringify(payload),
    })
  },

  async listAudit(
    config: WorkspaceApiConfig,
    companyId: string,
  ): Promise<{ events: AuditEvent[] }> {
    const response = await workspaceRequest<Record<string, unknown>>(
      config,
      url(companyId, '/audit'),
    )
    return { events: asArray(response.events ?? response) }
  },

  async getSummary(
    config: WorkspaceApiConfig,
    companyId: string,
  ): Promise<WorkspaceSummaryReport> {
    return workspaceRequest<WorkspaceSummaryReport>(config, url(companyId, '/summary'))
  },

  async listCustomers(
    config: WorkspaceApiConfig,
    companyId: string,
    q = '',
  ): Promise<{ query: string; count: number; customers: WorkspaceCustomer[] }> {
    const params = new URLSearchParams()
    if (q.trim()) params.set('q', q.trim())
    const suffix = params.size ? `?${params.toString()}` : ''
    const response = await workspaceRequest<Record<string, unknown>>(
      config,
      url(companyId, `/customers${suffix}`),
    )
    const customers = asArray<WorkspaceCustomer>(response.customers ?? response)
    return {
      query: q,
      count: typeof response.count === 'number' ? response.count : customers.length,
      customers,
    }
  },

  /** The file or photo goes as the raw request body. */
  readImport(config: WorkspaceApiConfig, companyId: string, file: Blob): Promise<ImportReadResult> {
    return workspaceRequest(config, `/workspaces/${companyId}/import/read`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/octet-stream' },
      body: file,
    })
  },

  checkImport(config: WorkspaceApiConfig, companyId: string, rows: ImportValues[]): Promise<{ rows: ImportedRow[] }> {
    return workspaceRequest(config, `/workspaces/${companyId}/import/check`, {
      method: 'POST',
      body: JSON.stringify({ rows }),
    })
  },

  saveImport(
    config: WorkspaceApiConfig,
    companyId: string,
    rows: ImportValues[],
    source: 'file' | 'photo' | 'form',
  ): Promise<ImportSaveResult> {
    return workspaceRequest(config, `/workspaces/${companyId}/import/save`, {
      method: 'POST',
      body: JSON.stringify({ rows, source, reviewer_confirmed: true }),
    })
  },

  createCustomer(
    config: WorkspaceApiConfig,
    companyId: string,
    payload: { full_name: string; phone: string; email?: string; customer_id?: string },
  ): Promise<{ customer: WorkspaceCustomer }> {
    return workspaceRequest<{ customer: WorkspaceCustomer }>(
      config,
      url(companyId, '/customers'),
      { method: 'POST', body: JSON.stringify(payload) },
    )
  },

  async listPayments(
    config: WorkspaceApiConfig,
    companyId: string,
    status = 'all',
  ): Promise<{
    status: string
    count: number
    total_outstanding_amount: number
    payments: WorkspacePayment[]
  }> {
    const response = await workspaceRequest<Record<string, unknown>>(
      config,
      url(companyId, `/payments?status=${encodeURIComponent(status)}`),
    )
    const payments = asArray<WorkspacePayment>(response.payments ?? response)
    return {
      status: String(response.status ?? status),
      count: typeof response.count === 'number' ? response.count : payments.length,
      total_outstanding_amount: Number(response.total_outstanding_amount ?? 0),
      payments,
    }
  },

  createPayment(
    config: WorkspaceApiConfig,
    companyId: string,
    payload: {
      customer_id: string
      amount: number
      due_date: string
      currency?: string
      invoice_number?: string
      status?: 'pending' | 'overdue'
    },
  ): Promise<{ payment: WorkspacePayment }> {
    return workspaceRequest<{ payment: WorkspacePayment }>(
      config,
      url(companyId, '/payments'),
      { method: 'POST', body: JSON.stringify(payload) },
    )
  },

  updatePayment(
    config: WorkspaceApiConfig,
    companyId: string,
    paymentId: string,
    payload: { status: 'pending' | 'overdue' | 'paid'; paid_date?: string },
  ): Promise<{ payment: WorkspacePayment }> {
    return workspaceRequest<{ payment: WorkspacePayment }>(
      config,
      url(companyId, `/payments/${encodeURIComponent(paymentId)}`),
      { method: 'PATCH', body: JSON.stringify(payload) },
    )
  },

  async getDue(
    config: WorkspaceApiConfig,
    companyId: string,
    reminderType = 'all',
    upcomingDays = 7,
  ): Promise<{
    reminder_type: string
    count: number
    eligible_payments: WorkspaceDuePayment[]
  }> {
    const params = new URLSearchParams({
      reminder_type: reminderType,
      upcoming_days: String(upcomingDays),
    })
    return workspaceRequest(config, url(companyId, `/due?${params.toString()}`))
  },

  createDrafts(
    config: WorkspaceApiConfig,
    companyId: string,
    upcomingDays = 7,
  ): Promise<{ new_reminders: number; skipped_duplicates: number }> {
    return workspaceRequest(config, url(companyId, '/reminders/drafts'), {
      method: 'POST',
      body: JSON.stringify({ upcoming_days: upcomingDays }),
    })
  },

  async listReminders(
    config: WorkspaceApiConfig,
    companyId: string,
    options: { status?: string; limit?: number; includeMessage?: boolean } = {},
  ): Promise<{ status: string; count: number; reminders: WorkspaceReminder[]; automatic?: AutoReminderSetting }> {
    const params = new URLSearchParams({
      status: options.status ?? 'all',
      limit: String(options.limit ?? 200),
      include_message: String(options.includeMessage ?? true),
    })
    const response = await workspaceRequest<Record<string, unknown>>(
      config,
      url(companyId, `/reminders?${params.toString()}`),
    )
    const reminders = asArray<WorkspaceReminder>(response.reminders ?? response)
    return {
      status: String(response.status ?? 'all'),
      count: typeof response.count === 'number' ? response.count : reminders.length,
      reminders,
      automatic: response.automatic as AutoReminderSetting | undefined,
    }
  },

  approveReminder(
    config: WorkspaceApiConfig,
    companyId: string,
    reminderId: number,
    payload: {
      decision: 'approved' | 'rejected'
      reviewer_confirmed: boolean
      allow_retry_failed?: boolean
      allow_retry_unconfirmed?: boolean
    },
  ): Promise<WorkspaceReminder> {
    return workspaceRequest<WorkspaceReminder>(
      config,
      url(companyId, `/reminders/${reminderId}/approval`),
      { method: 'POST', body: JSON.stringify(payload) },
    )
  },

  sendReminders(
    config: WorkspaceApiConfig,
    companyId: string,
    payload: {
      dry_run: boolean
      reminder_id?: number | null
      template_name?: string | null
      language_code?: string
    },
  ): Promise<WorkspaceDispatchSummary> {
    return workspaceRequest<WorkspaceDispatchSummary>(config, url(companyId, '/reminders/send'), {
      method: 'POST',
      body: JSON.stringify(payload),
    })
  },

  syncDelivery(
    config: WorkspaceApiConfig,
    companyId: string,
    minutes = 1440,
  ): Promise<{ provider: string; checked: number; updated: number }> {
    return workspaceRequest(config, url(companyId, `/reminders/sync-delivery?minutes=${minutes}`), {
      method: 'POST',
    })
  },

  listSurveys(
    config: WorkspaceApiConfig,
    companyId: string,
  ): Promise<{ surveys: WorkspaceSurvey[]; readiness: SurveyReadiness }> {
    return workspaceRequest(config, url(companyId, '/surveys'))
  },

  createSurveyDrafts(
    config: WorkspaceApiConfig,
    companyId: string,
  ): Promise<{ new_surveys: number; already_surveyed: number; opted_out: number }> {
    return workspaceRequest(config, url(companyId, '/surveys/drafts'), { method: 'POST' })
  },

  decideSurvey(
    config: WorkspaceApiConfig,
    companyId: string,
    surveyId: number,
    payload: {
      decision: 'approved' | 'rejected'
      reviewer_confirmed: boolean
      allow_retry_failed?: boolean
    },
  ): Promise<{ survey: WorkspaceSurvey }> {
    return workspaceRequest(config, url(companyId, `/surveys/${surveyId}/approval`), {
      method: 'POST',
      body: JSON.stringify(payload),
    })
  },

  sendSurvey(
    config: WorkspaceApiConfig,
    companyId: string,
    surveyId: number,
    dryRun: boolean,
  ): Promise<DispatchTotals> {
    return workspaceRequest(config, url(companyId, `/surveys/${surveyId}/send`), {
      method: 'POST',
      body: JSON.stringify({ dry_run: dryRun }),
    })
  },

  markSurveyHandled(
    config: WorkspaceApiConfig,
    companyId: string,
    surveyId: number,
  ): Promise<{ survey: WorkspaceSurvey }> {
    return workspaceRequest(config, url(companyId, `/surveys/${surveyId}/handled`), {
      method: 'POST',
    })
  },

  getConnections(config: WorkspaceApiConfig, companyId: string): Promise<CompanyConnections> {
    return workspaceRequest<CompanyConnections>(config, url(companyId, '/connections'))
  },

  saveAiConnection(
    config: WorkspaceApiConfig,
    companyId: string,
    body: { provider: string; api_key: string; model: string },
  ): Promise<CompanyConnections> {
    return workspaceRequest<CompanyConnections>(config, url(companyId, '/connections/ai'), {
      method: 'PUT',
      body: JSON.stringify(body),
    })
  },

  saveWhatsAppConnection(
    config: WorkspaceApiConfig,
    companyId: string,
    body: { provider: string; fields: Record<string, string> },
  ): Promise<CompanyConnections> {
    return workspaceRequest<CompanyConnections>(config, url(companyId, '/connections/whatsapp'), {
      method: 'PUT',
      body: JSON.stringify(body),
    })
  },

  removeConnection(config: WorkspaceApiConfig, companyId: string, kind: 'ai' | 'whatsapp'): Promise<CompanyConnections> {
    return workspaceRequest<CompanyConnections>(config, url(companyId, `/connections/${kind}`), { method: 'DELETE' })
  },

  async getIntegrations(
    config: WorkspaceApiConfig,
    companyId: string,
  ): Promise<{ integrations: WorkspaceIntegration[] }> {
    const response = await workspaceRequest<Record<string, unknown>>(
      config,
      url(companyId, '/integrations'),
    )
    return { integrations: asArray<WorkspaceIntegration>(response.integrations ?? response) }
  },

  updateIntegration(
    config: WorkspaceApiConfig,
    companyId: string,
    key: string,
    payload: { enabled?: boolean; sender_label?: string; spreadsheet_name?: string },
  ): Promise<{ integration: WorkspaceIntegration }> {
    return workspaceRequest<{ integration: WorkspaceIntegration }>(
      config,
      url(companyId, `/integrations/${encodeURIComponent(key)}`),
      { method: 'PATCH', body: JSON.stringify(payload) },
    )
  },

  getWhatsappStatus(
    config: WorkspaceApiConfig,
    companyId: string,
  ): Promise<WorkspaceWhatsAppStatus> {
    return workspaceRequest<WorkspaceWhatsAppStatus>(config, url(companyId, '/whatsapp/status'))
  },

  listConversations(config: WorkspaceApiConfig, companyId: string): Promise<{ conversations: AgentConversation[] }> {
    return workspaceRequest(config, url(companyId, '/agent/conversations'))
  },

  getConversation(
    config: WorkspaceApiConfig,
    companyId: string,
    conversationId: string,
  ): Promise<{ conversation: AgentConversation; messages: AgentMessage[] }> {
    return workspaceRequest(config, url(companyId, `/agent/conversations/${encodeURIComponent(conversationId)}`))
  },

  deleteConversation(config: WorkspaceApiConfig, companyId: string, conversationId: string): Promise<unknown> {
    return workspaceRequest(config, url(companyId, `/agent/conversations/${encodeURIComponent(conversationId)}`), {
      method: 'DELETE',
    })
  },

  askAgent(
    config: WorkspaceApiConfig,
    companyId: string,
    payload: { question: string; conversation_id?: string },
    onEvent: (event: AgentStreamEvent) => void,
  ): Promise<void> {
    return streamRequest(config, url(companyId, '/agent/chat'), payload, onEvent)
  },
}
