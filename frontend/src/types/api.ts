export type NavRoute =
  | 'overview'
  | 'due-queue'
  | 'reminders'
  | 'customers'
  | 'agent'

export type PaymentStatus = 'pending' | 'overdue' | 'paid'
export type ReminderType = 'overdue' | 'due_today' | 'upcoming'
export type ReminderStatus =
  | 'pending'
  | 'approved'
  | 'rejected'
  | 'mock_sent'
  | 'sent'
  | 'failed'

export interface HealthResponse {
  status: string
  database: string
  llm_configured: boolean
  llm_provider: string | null
  llm_model: string | null
  whatsapp_provider?: string
  whatsapp_configured: boolean
  whatsapp_webhook_configured?: boolean
  whatsapp_default_template?: string | null
}

export interface RootInfoResponse {
  service: string
  status: string
  docs: string
  health: string
  api_key_protected: boolean
  llm_configured: boolean
  llm_provider: string | null
  llm_model: string | null
  whatsapp_provider?: string
  whatsapp_configured: boolean
  whatsapp_webhook_configured?: boolean
  whatsapp_default_template?: string | null
}

export interface WhatsAppTemplateInfo {
  name: string
  language: string
  category: string
  status: string
  param_style: 'none' | 'named' | 'positional'
  param_names: string[]
  positional_count: number
  has_media_header: boolean
}

export interface WhatsAppDiagnosticIssue {
  entity_type: string
  error_code: number | null
  message: string
  solution: string
}

export interface WhatsAppStatusResponse {
  provider?: 'meta' | 'green_api' | string
  configured: boolean
  api_version: string
  phone_number_id: string | null
  display_phone_number: string | null
  verified_name: string | null
  is_test_number: boolean
  account_mode: string | null
  quality_rating: string | null
  waba_id: string | null
  app_id: string | null
  can_send_message: 'AVAILABLE' | 'LIMITED' | 'BLOCKED' | 'UNCONFIGURED' | 'UNKNOWN' | string
  webhook_verify_token_set: boolean
  webhook_app_secret_set: boolean
  meta_webhook_subscribed: boolean | null
  webhook_configured: boolean
  default_template_name: string | null
  default_template_language: string
  blockers: WhatsAppDiagnosticIssue[]
  warnings: WhatsAppDiagnosticIssue[]
  templates: WhatsAppTemplateInfo[]
  ready_for_live_delivery: boolean
  live_check_error: string | null
}

export interface CustomerRecord {
  customer_id: string
  full_name: string
  phone: string
  email: string | null
}

export interface PaymentRecord {
  payment_id: string
  customer_id: string
  customer_name?: string
  phone?: string
  invoice_number: string
  amount: number
  currency: string
  due_date: string
  status: PaymentStatus
  paid_date: string | null
}

export interface DuePaymentItem {
  payment_id: string
  customer_id: string
  customer_name: string
  phone: string
  invoice_number: string
  amount: number
  due_date: string
  reminder_type: ReminderType
}

export interface ReminderHistoryItem {
  reminder_id: number
  customer_id: string
  customer_name: string
  phone: string
  payment_id: string
  invoice_number: string
  amount: number
  currency: string
  due_date: string
  payment_status: PaymentStatus
  reminder_type: ReminderType
  status: ReminderStatus
  sent_at: string | null
  whatsapp_message_id?: string | null
  delivery_status?: string | null
  failure_reason?: string | null
  message?: string
}

export interface SummaryReportResponse {
  total_payments: number
  payments_by_status: Record<string, number>
  total_outstanding_amount: number
  total_reminders: number
  reminders_by_status: Record<string, number>
  reminders_by_delivery_status?: Record<string, number>
  pending_approval_count: number
  approved_ready_to_send_count: number
}

export interface DraftCreationResponse {
  new_reminders: number
  skipped_duplicates: number
}

export interface ApprovalResponse {
  reminder_id: number
  payment_id: string
  customer_id: string
  reminder_type: ReminderType
  status: ReminderStatus
}

export interface DispatchResultItem {
  reminder_id: number
  customer_name: string
  recipient?: string
  status: 'dry_run' | 'sent' | 'failed'
  delivery_status?: string
  provider?: 'meta' | 'green_api' | string
  accepted_by_meta?: boolean
  delivery_confirmed?: boolean
  webhook_configured?: boolean
  dispatch_mode?: 'text' | 'template'
  template_name?: string
  delivery_note?: string
  message_id?: string
  error?: string
}

export interface SyncDeliveryResponse {
  provider: string
  checked: number
  updated: number
}

export interface DispatchSummaryResponse {
  dry_run: boolean
  total: number
  sent: number
  failed: number
  errors: string[]
  results: DispatchResultItem[]
}

export interface ChatTurn {
  role: 'user' | 'assistant'
  content: string
}

export interface AgentStepLog {
  id: string
  kind: 'status' | 'tool'
  label: string
  toolName?: string
  status: 'running' | 'done' | 'error'
  elapsedSeconds?: number
}

export interface ChatMessageItem extends ChatTurn {
  id: string
  steps?: AgentStepLog[]
  elapsedSeconds?: number
  toolCount?: number
  streaming?: boolean
  streamMode?: 'sse' | 'rest'
}

export type AgentStreamEvent =
  | { type: 'status'; stage: string; label: string }
  | { type: 'tool_start'; tool: string; tool_call_id: string; label: string }
  | {
      type: 'tool_done'
      tool: string
      tool_call_id: string
      elapsed_seconds: number
    }
  | { type: 'token'; content: string }
  | {
      type: 'done'
      reply: string
      tool_count: number
      elapsed_seconds: number
    }
  | { type: 'error'; status?: number; detail: string }

export interface AgentChatResponse {
  reply: string
}

export interface ConnectionSettings {
  baseUrl: string
  apiKey: string
}
