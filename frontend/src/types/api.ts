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
  whatsapp_configured: boolean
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
  whatsapp_configured: boolean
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
  dispatch_mode?: 'text' | 'template'
  delivery_note?: string
  message_id?: string
  error?: string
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
