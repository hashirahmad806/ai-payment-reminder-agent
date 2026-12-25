export type WorkspaceRole = 'owner' | 'admin' | 'operator' | 'viewer'

export type IntegrationKey =
  | 'google_oauth'
  | 'google_sheets'
  | 'google_gemini'
  | 'gmail'
  | 'whatsapp'

export type IntegrationState = 'connected' | 'not_configured' | 'needs_attention'

export interface AuthUser {
  id: string
  email: string
  full_name: string
  is_platform_owner?: boolean
}

export interface RegisterPayload {
  email: string
  password: string
  full_name: string
  company_name?: string
  activation_code?: string
  invite_token?: string
  lending_type?: string
  currency?: string
  whatsapp_provider?: string
  ai_provider?: string
}

export interface ActivationLink {
  id: string
  email: string
  company_name: string | null
  state: 'waiting' | 'used' | 'expired' | 'cancelled'
  created_at: string
  expires_at: string
  used_at: string | null
}

/** The code is returned once, when the link is made. */
export interface NewActivationLink {
  code: string
  link: ActivationLink
}

export interface ActivationDetails {
  email: string
  company_name: string | null
  has_account: boolean
}

export interface WorkspaceSummary {
  id: string
  name: string
  slug: string
  lending_type: string | null
  currency: string
  role: WorkspaceRole
  onboarding_complete: boolean
  ai_provider: string | null
  whatsapp_provider: string | null
}

export interface WorkspaceDetail extends WorkspaceSummary {
  settings: Record<string, unknown>
  created_at: string
}

export interface AuthResponse {
  token: string
  user: AuthUser
  workspaces: WorkspaceSummary[]
}

/** `/auth/me` describes the session but never re-issues its token. */
export type SessionResponse = Omit<AuthResponse, 'token'>

export interface ProvidersResponse {
  google: { enabled: boolean; client_id: string | null }
  password: { enabled: boolean }
}

export interface WorkspaceListResponse {
  workspaces: WorkspaceSummary[]
}

export interface WorkspaceCreateResponse {
  workspace: WorkspaceSummary
}

export interface WorkspaceDetailResponse {
  workspace: WorkspaceDetail
}

export interface MemberRecord {
  id: string
  email: string
  full_name: string
  role: WorkspaceRole
  joined_at: string
}

export interface InvitationResponse {
  invite_token: string
  email: string
  role: WorkspaceRole
  expires_at: string
}

export interface PendingInvitation {
  id: string
  email: string
  role: WorkspaceRole
  created_at: string
  expires_at: string
  expired: boolean
}

export interface Subscription {
  state: 'no_end_date' | 'active' | 'past_due' | 'unpaid' | 'paused'
  blocked: boolean
  monthly_fee: number | null
  paid_until: string | null
  stops_on: string | null
}

export interface ClientCompany extends Subscription {
  id: string
  name: string
  owner_email: string | null
  people: number
  borrowers: number
  joined_at: string
}

export interface AuditEvent {
  id: string
  actor_email: string
  action: string
  target: string
  created_at: string
  metadata?: Record<string, unknown>
}

export interface WorkspaceCustomer {
  customer_id: string
  full_name: string
  phone: string
  email: string | null
  company_id: string
}

export interface WorkspacePayment {
  payment_id: string
  customer_id: string
  customer_name: string
  phone: string
  invoice_number: string
  amount: number
  currency: string
  due_date: string
  status: 'pending' | 'overdue' | 'paid'
  paid_date: string | null
  company_id?: string
}

/** One line of a borrower list, as text, before and after the server checks it. */
export interface ImportValues {
  full_name: string
  phone: string
  email: string
  amount: string
  due_date: string
  invoice_number: string
  status: string
}

export interface ImportedRow extends ImportValues {
  has_loan: boolean
  known_borrower: boolean
  problems: Partial<Record<keyof ImportValues, string>>
}

export interface ImportReadResult {
  source: 'file' | 'photo'
  notes: string[]
  rows: ImportedRow[]
}

export interface ImportSaveResult {
  saved: boolean
  rows: ImportedRow[]
  borrowers_added: number
  loans_added: number
}

export interface WorkspaceDuePayment {
  payment_id: string
  customer_id: string
  customer_name: string
  phone: string
  invoice_number: string
  amount: number
  currency?: string
  due_date: string
  reminder_type: 'overdue' | 'due_today' | 'upcoming'
}

export interface WorkspaceReminder {
  reminder_id: number
  customer_id: string
  customer_name: string
  phone: string
  payment_id: string
  invoice_number: string
  amount: number
  currency: string
  due_date: string
  payment_status: 'pending' | 'overdue' | 'paid'
  reminder_type: 'overdue' | 'due_today' | 'upcoming'
  status: 'pending' | 'approved' | 'rejected' | 'sent' | 'failed' | 'mock_sent'
  sent_at: string | null
  whatsapp_message_id: string | null
  delivery_status: string | null
  failure_reason: string | null
  message?: string
}

export type SurveyAnswer = 'already_paid' | 'will_pay_soon' | 'needs_more_time' | 'amount_problem'

export type SurveyAttention =
  | 'already_paid'
  | 'needs_more_time'
  | 'amount_problem'
  | 'promise_missed'
  | 'unclear_reply'
  | 'followup_failed'

export interface WorkspaceSurvey {
  survey_id: number
  customer_id: string
  customer_name: string
  phone: string
  payment_id: string
  invoice_number: string
  amount: number
  currency: string
  due_date: string
  payment_status: 'pending' | 'overdue' | 'paid'
  message: string
  followup_message: string
  status:
    | 'pending'
    | 'approved'
    | 'rejected'
    | 'sending'
    | 'sent'
    | 'date_requested'
    | 'answered'
    | 'needs_review'
    | 'opted_out'
    | 'failed'
  delivery_status: string | null
  failure_reason: string | null
  sent_at: string | null
  answer: SurveyAnswer | null
  promised_date: string | null
  attention: SurveyAttention | null
  handled: boolean
  replies: { text: string; received_at: string }[]
}

export interface SurveyReadiness {
  provider: string
  ready: boolean
  problems: string[]
}

export interface WorkspaceSummaryReport {
  total_principal: number
  total_expected_return: number
  total_recovered: number
  overdue_exposure: number
  borrowers_count: number
  loans_count: number
  pending_approval_count: number
  approved_ready_count: number
  survey_attention_count?: number
  onboarding_complete: boolean
}

export interface WorkspaceIntegration {
  key: IntegrationKey
  label: string
  state: IntegrationState
  detail: string
  can_configure: boolean
  enabled?: boolean
  sender_label?: string | null
  spreadsheet_name?: string | null
}

export interface WorkspaceWhatsAppStatus {
  provider?: string
  configured: boolean
  can_send_message?: string
  ready_for_live_delivery?: boolean
  blockers?: unknown[]
  warnings?: unknown[]
  [key: string]: unknown
}

export interface WorkspaceDispatchResult {
  reminder_id: number
  customer_name: string
  recipient?: string
  status: 'dry_run' | 'sent' | 'failed'
  delivery_status?: string
  provider?: string
  message_id?: string
  error?: string
  delivery_note?: string
}

export interface DispatchTotals {
  dry_run: boolean
  total: number
  sent: number
  failed: number
  errors: string[]
}

export interface WorkspaceDispatchSummary extends DispatchTotals {
  results: WorkspaceDispatchResult[]
}

export interface WorkspaceAgentReference {
  customer_id: string
  name: string
  amount: number | null
  currency: string | null
  due_date: string | null
  status: 'pending' | 'overdue' | 'paid' | null
  pending_reminder_id: number | null
}

export interface AgentConversation {
  id: string
  title: string
  updated_at: string
}

export interface AgentStep {
  id?: string
  label: string
  done?: boolean
}

export interface AgentMessage {
  id: number
  role: 'user' | 'assistant'
  content: string
  status: 'working' | 'done' | 'failed'
  steps: AgentStep[]
  references: WorkspaceAgentReference[]
}

export type AgentStreamEvent =
  | { type: 'start'; conversation: AgentConversation; question: AgentMessage; answer: AgentMessage }
  | { type: 'step'; id: string; label: string; done: boolean }
  | { type: 'token'; text: string }
  | { type: 'reset' }
  | { type: 'done'; message: AgentMessage }

/** A company's own AI key and WhatsApp account. Saved secrets are never sent back. */
export interface AutoReminderSetting {
  enabled: boolean
  days_before: number
}

export interface CompanyConnections {
  can_change: boolean
  auto_reminders?: AutoReminderSetting
  /** Null for the website owner's own companies, which are not billed. */
  subscription?: Subscription | null
  can_store_keys: boolean
  storage_warning: boolean
  ai_providers: { key: string; label: string; model: string }[]
  ai: {
    own: { provider: string; label: string; model: string; hint: string | null } | null
    built_in: boolean
  }
  whatsapp: {
    own: { provider: string; label: string; hint: string | null } | null
    built_in: boolean
    webhook: { url: string; token: string } | null
  }
}
