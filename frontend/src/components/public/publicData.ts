/** Sample content for the public pages. Every company, borrower and amount here is invented. */
import type { StatusTone } from './PublicPrimitives'

export interface Scenario {
  id: string
  tab: string
  company: string
  prompt: string
  steps: { tool: string; source: string; detail: string }[]
  recipient: string
  message: string
  gate: string
  done: string
}

export const SCENARIOS: Scenario[] = [
  {
    id: 'overdue',
    tab: 'Overdue scan',
    company: 'Indus Microfinance',
    prompt: 'Find overdue payments above PKR 40,000 and prepare reminders.',
    steps: [
      { tool: 'read_company_ledger', source: 'Database', detail: 'Opened the Indus Microfinance workspace only. No other company is visible.' },
      { tool: 'find_overdue', source: 'Date check', detail: 'Two matches: Tariq Mehmood, PKR 68,500, 6 days late. Sadia Qureshi, PKR 44,200, 3 days late.' },
      { tool: 'draft_reminder', source: 'AI draft', detail: 'Wrote a polite reminder using the exact amount, invoice and due date.' },
    ],
    recipient: 'Tariq Mehmood',
    message: 'Assalam-o-Alaikum Tariq sb, a courteous reminder from Indus Microfinance: PKR 68,500 on invoice IMF-2041 was due on 28 November. Please reply with your transfer slip, or tell us if you need more time.',
    gate: 'Held until a person approves it.',
    done: 'Approved and sent. Waiting for the delivery receipt.',
  },
  {
    id: 'today',
    tab: 'Due today',
    company: 'Zafar Trade Credit',
    prompt: 'Draft reminders for buyers whose payments are due today.',
    steps: [
      { tool: 'find_due_today', source: 'Date check', detail: 'One match: Al-Hamra Distributors, PKR 142,800, due today.' },
      { tool: 'check_duplicates', source: 'Database', detail: 'No reminder has been sent for this payment today.' },
      { tool: 'draft_reminder', source: 'AI draft', detail: 'Saved the draft to the approval queue.' },
    ],
    recipient: 'Kamran Aziz, Al-Hamra Distributors',
    message: 'Dear Kamran Aziz, a friendly reminder from Zafar Trade Credit: PKR 142,800 on invoice ZTC-914 is due today. Please share your deposit confirmation once it is sent.',
    gate: 'Held until a person approves it.',
    done: 'Approved and sent. Waiting for the delivery receipt.',
  },
  {
    id: 'survey',
    tab: 'Late-payment survey',
    company: 'Safa Instalment Mart',
    prompt: 'Ask late borrowers what is holding up their payment.',
    steps: [
      { tool: 'find_overdue', source: 'Date check', detail: 'One match: Nadia Farooq, USD 485, 4 days late.' },
      { tool: 'draft_survey', source: 'Survey', detail: 'Prepared one short question the borrower can answer on WhatsApp.' },
      { tool: 'wait_for_reply', source: 'WhatsApp', detail: 'The answer and any promised date will appear in Surveys.' },
    ],
    recipient: 'Nadia Farooq',
    message: 'Hello Nadia, your payment of USD 485 to Safa Instalment Mart is a few days late. Could you tell us what is holding it up, and when you expect to pay?',
    gate: 'Surveys need approval too.',
    done: 'Approved and sent. The reply will be read into Surveys.',
  },
]

export const PIPELINE = [
  {
    title: 'Borrowers and payments',
    tag: 'Record',
    summary: 'Keep each borrower, amount and due date in one company workspace. Every reminder starts from these records.',
    panel: 'Payment record',
    lines: ["borrower:  'Tariq Mehmood'", "phone:     '+92 314 842 1903'", "invoice:   'IMF-2041'", 'amount:    PKR 68,500', "due_date:  '2026-11-28'"],
    rule: 'Every record belongs to one company and is never shown to another.',
  },
  {
    title: 'Due-date sorting',
    tag: 'Classify',
    summary: 'PayPulse sorts open payments into overdue, due today and upcoming, looking ahead from 1 to 30 days.',
    panel: 'Due window',
    lines: ['overdue:    2 payments | PKR 112,700', 'due_today:  1 payment  | PKR 38,400', 'upcoming:   3 payments | PKR 149,200'],
    rule: 'Dates are worked out by code, not guessed by the AI.',
  },
  {
    title: 'AI drafting',
    tag: 'Draft',
    summary: 'The agent writes a respectful message from the borrower’s name, the exact amount, the invoice and the due date.',
    panel: 'What the draft may use',
    lines: ['fields:  [name, invoice, amount, due_date]', "status:  'pending'", "sent:    false"],
    rule: 'Names, amounts and dates come from your records.',
  },
  {
    title: 'Human approval',
    tag: 'Approve',
    summary: 'A person reads the exact text, recipient and amount. They approve it, reject it or edit it first.',
    panel: 'Approval gate',
    lines: ["before:  'pending'", 'reviewer_confirmed = true', "after:   'approved'"],
    rule: 'The send step refuses anything a person has not approved.',
  },
  {
    title: 'WhatsApp sending',
    tag: 'Dispatch',
    summary: 'Approved messages go through Green-API or the Meta Cloud API. A test run comes first, so nothing is sent by accident.',
    panel: 'Send settings',
    lines: ["channel:  'green_api' | 'meta'", 'dry_run = true          // default', 'allow_retry_failed = true  // retries only'],
    rule: 'A real send is always a separate, deliberate step.',
  },
  {
    title: 'Delivery and replies',
    tag: 'Verify',
    summary: 'Receipts keep queued, sent, delivered and read apart. Survey replies show why a payment is late.',
    panel: 'Delivery states',
    lines: ['queued -> sent -> delivered -> read', "failed:  shown with the provider's reason"],
    rule: 'An unconfirmed message is shown as unconfirmed, never as delivered.',
  },
] as const

export type Bucket = 'overdue' | 'due_today' | 'upcoming'

interface SampleLoan {
  invoice: string
  borrower: string
  phone: string
  amount: number
  due: string
  bucket: Bucket
  days: number
}

export interface SampleCompany {
  id: string
  name: string
  short: string
  currency: string
  borrowers: number
  sender: string
  loans: SampleLoan[]
}

export const COMPANIES: SampleCompany[] = [
  {
    id: 'indus', name: 'Indus Microfinance', short: 'Indus', currency: 'PKR', borrowers: 5, sender: 'Green-API',
    loans: [
      { invoice: 'IMF-2041', borrower: 'Tariq Mehmood', phone: '+92 314 842 1903', amount: 68500, due: '28 Nov 2026', bucket: 'overdue', days: 6 },
      { invoice: 'IMF-2088', borrower: 'Sadia Qureshi', phone: '+92 301 519 4482', amount: 44200, due: '1 Dec 2026', bucket: 'overdue', days: 3 },
      { invoice: 'IMF-2104', borrower: 'Bilal Ahmed Raza', phone: '+92 333 904 1176', amount: 38400, due: '4 Dec 2026', bucket: 'due_today', days: 0 },
      { invoice: 'IMF-2119', borrower: 'Hina Javed', phone: '+92 345 220 7318', amount: 52000, due: '8 Dec 2026', bucket: 'upcoming', days: 4 },
    ],
  },
  {
    id: 'zafar', name: 'Zafar Trade Credit', short: 'Zafar', currency: 'PKR', borrowers: 4, sender: 'Meta Cloud API',
    loans: [
      { invoice: 'ZTC-914', borrower: 'Al-Hamra Distributors', phone: '+92 321 784 9102', amount: 142800, due: '4 Dec 2026', bucket: 'due_today', days: 0 },
      { invoice: 'ZTC-902', borrower: 'Rehman Wholesale', phone: '+92 300 448 2917', amount: 96500, due: '30 Nov 2026', bucket: 'overdue', days: 4 },
      { invoice: 'ZTC-927', borrower: 'City Hardware', phone: '+92 312 670 5524', amount: 210000, due: '10 Dec 2026', bucket: 'upcoming', days: 6 },
    ],
  },
  {
    id: 'safa', name: 'Safa Instalment Mart', short: 'Safa', currency: 'USD', borrowers: 3, sender: 'Green-API',
    loans: [
      { invoice: 'SIM-498', borrower: 'Nadia Farooq', phone: '+1 312 555 0147', amount: 485, due: '30 Nov 2026', bucket: 'overdue', days: 4 },
      { invoice: 'SIM-512', borrower: 'Muhammad Usman', phone: '+1 312 555 0192', amount: 640, due: '7 Dec 2026', bucket: 'upcoming', days: 3 },
    ],
  },
]

export const LOAN_FILTERS: { id: Bucket | 'all'; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'overdue', label: 'Overdue' },
  { id: 'due_today', label: 'Due today' },
  { id: 'upcoming', label: 'Upcoming' },
]

export function bucketPill(loan: { bucket: Bucket; days: number }): { tone: StatusTone; label: string } {
  if (loan.bucket === 'overdue') return { tone: 'danger', label: `Overdue ${loan.days}d` }
  if (loan.bucket === 'due_today') return { tone: 'warning', label: 'Due today' }
  return { tone: 'info', label: `Upcoming ${loan.days}d` }
}

export const MARQUEE = [
  { name: 'Green-API' },
  { name: 'Meta WhatsApp' },
  { name: 'Groq' },
  { name: 'OpenAI' },
  { name: 'Google Sign-In' },
  { name: 'Google Gemini', planned: true },
  { name: 'Google Sheets', planned: true },
  { name: 'Gmail', planned: true },
]

export const STACK_TILES: { name: string; status: string; tone: StatusTone; text: string }[] = [
  { name: 'Groq or OpenAI', status: 'Available', tone: 'emerald', text: 'Writes the reminder drafts and answers questions about your own ledger.' },
  { name: 'Google Sign-In', status: 'Optional', tone: 'info', text: 'Lets your team sign in with a Google account once the server has a client ID.' },
  { name: 'Google Sheets', status: 'Planned', tone: 'neutral', text: 'Will keep your loan sheet and PayPulse in step. Not built yet.' },
  { name: 'Gemini and Gmail', status: 'Planned', tone: 'neutral', text: 'Another choice for drafting, and email notices beside WhatsApp. Not built yet.' },
]

export const ROLES = [
  {
    id: 'officer',
    label: 'Loan Officer',
    headline: 'Open one queue and see who needs a reminder today.',
    bullets: [
      'Filter payments by overdue, due today or the next 1 to 30 days.',
      'Read each prepared message beside the borrower and the amount.',
      'Mark a payment as paid when the money arrives.',
    ],
    metric: 'Due windows in one queue',
    value: '3',
  },
  {
    id: 'admin',
    label: 'Company Admin',
    headline: 'Control who joins, who approves and which channel sends.',
    bullets: [
      'Invite teammates with a viewer, operator or admin role.',
      'See which connections are ready and which still need setup.',
      'Look back through the record of workspace actions.',
    ],
    metric: 'Unapproved sends permitted',
    value: '0',
  },
  {
    id: 'recovery',
    label: 'Recovery Lead',
    headline: 'Ask plain questions about your whole portfolio.',
    bullets: [
      'Ask who is overdue, by how much and since when.',
      'See what the agent read before it answered.',
      'Use survey replies to learn why payments are late.',
    ],
    metric: 'Companies one answer can read',
    value: '1',
  },
]

export const PLANS = [
  {
    name: 'Guided',
    eyebrow: 'For in-house teams',
    text: 'Your loan officers run the daily queue while PayPulse does the heavy lifting.',
    unit: '/ company workspace',
    features: ['Separate company workspace', 'AI reminder drafts', 'Late-payment surveys', 'Approval before every send'],
    cta: 'Start Guided',
  },
  {
    name: 'Fully Managed',
    eyebrow: 'For lean credit teams',
    text: 'We help you set up the channel, watch delivery and tune the message timing.',
    unit: '/ portfolio',
    features: ['Everything in Guided', 'Help with timing and tone', 'Help with failed deliveries', 'Your approver keeps the final say'],
    cta: 'Start Fully Managed',
    featured: true,
  },
]

export const FAQ_ITEMS = [
  {
    q: 'Why not just use a chatbot?',
    a: 'A chatbot can write a polite message, but it cannot show which payment it read. PayPulse ties each draft to one borrower record, a calculated due date and the person who approved it.',
  },
  {
    q: 'Does PayPulse contact borrowers without a person?',
    a: 'No. Every reminder and survey waits until someone on your team approves the recipient, the amount and the wording. The send step refuses anything else.',
  },
  {
    q: 'Can several lending companies use it safely?',
    a: 'Yes. Each company has its own workspace with separate borrowers, payments, reminders and history. People only see the companies they belong to.',
  },
  {
    q: 'What happens when a WhatsApp message fails?',
    a: 'It is marked as failed with the provider’s reason. Your team can retry it, and a retry also needs a deliberate choice.',
  },
  {
    q: 'What is a late-payment survey?',
    a: 'A short WhatsApp question that asks a borrower why a payment is late and when they expect to pay. You approve it first, and the answers appear in your workspace.',
  },
  {
    q: 'Can it connect to our Google Sheets loan book?',
    a: 'Not yet. Google Sheets sync is planned. Today you add borrowers and payments in the workspace.',
  },
]

export const PLATFORM_POINTS = [
  { label: 'Grounded answers', title: 'Amounts come from your records', text: 'Balances, dates and phone numbers are read from your company’s own database rows.' },
  { label: 'Visible reading', title: 'See what the agent used', text: 'Each answer shows how many borrowers, payments and reminders it read.' },
  { label: 'Safe sending', title: 'Duplicate sends are blocked', text: 'A payment cannot be messaged twice by accident in the same cycle.' },
]

export const CAPABILITIES = [
  { name: 'Borrower and payment lookup', tag: 'Your company only', text: 'Finds a borrower’s contact details, open payments and history inside the active workspace.' },
  { name: 'Due-date sorting', tag: 'Overdue · Today · 1–30 days', text: 'Sorts every open payment by date with plain calculations, not AI guesses.' },
  { name: 'Reminder drafting', tag: 'Groq or OpenAI', text: 'Prepares polite messages with the exact amount, invoice and due date.' },
  { name: 'Human approval', tag: 'reviewer_confirmed = true', text: 'Holds every draft until a person approves it. The agent cannot approve or send.' },
  { name: 'WhatsApp sending', tag: 'Green-API or Meta', text: 'Starts with a test run, then sends approved messages through your chosen channel.' },
  { name: 'Late-payment surveys', tag: 'Ask why, ask when', text: 'Asks late borrowers what happened and collects the date they expect to pay.' },
]

export const DELIVERY_STAGES = [
  { label: 'Queued', detail: 'WhatsApp accepted the request. Delivery is not confirmed yet.' },
  { label: 'Sent', detail: 'The provider says the message has left its system.' },
  { label: 'Delivered', detail: 'A receipt confirms that the message reached the phone.' },
  { label: 'Read', detail: 'A read receipt arrives if the borrower’s settings allow it.' },
]

export const SHEET_MAPPING: { column: string; field: string; direction: string; tone: StatusTone }[] = [
  { column: 'A: Borrower_Name', field: 'Borrower name', direction: 'Sheet to PayPulse', tone: 'emerald' },
  { column: 'B: Phone_WhatsApp', field: 'WhatsApp number', direction: 'Sheet to PayPulse', tone: 'emerald' },
  { column: 'C: Amount', field: 'Payment amount', direction: 'Sheet to PayPulse', tone: 'emerald' },
  { column: 'D: Due_Date', field: 'Due date', direction: 'Both ways', tone: 'info' },
  { column: 'E: Delivery_Status', field: 'Delivery receipt', direction: 'PayPulse to sheet', tone: 'warning' },
]

export interface LendingProfile {
  id: string
  title: string
  tagline: string
  facts: { label: string; value: string }[]
  workflow: string[]
  sample: { name: string; company: string; invoice: string; amount: string }
}

export const PROFILES: LendingProfile[] = [
  {
    id: 'microfinance',
    title: 'Microfinance',
    tagline: 'Friendly weekly and monthly reminders for large groups of borrowers.',
    facts: [
      { label: 'Typical cycle', value: 'Weekly or monthly' },
      { label: 'Suggested channel', value: 'Green-API' },
      { label: 'Reminder timing', value: '3 days before, due day' },
    ],
    workflow: [
      'Field officers add new borrowers and due dates to the workspace.',
      'PayPulse prepares a short, respectful message for each payment due.',
      'The branch lead reviews and approves the morning’s reminders together.',
    ],
    sample: { name: 'Tariq sb', company: 'Indus Microfinance', invoice: 'IMF-2041', amount: 'PKR 68,500' },
  },
  {
    id: 'sme',
    title: 'SME finance',
    tagline: 'Larger repayments, fewer clients and a clear record of every contact.',
    facts: [
      { label: 'Typical cycle', value: 'Monthly' },
      { label: 'Suggested channel', value: 'Meta Cloud API' },
      { label: 'Reminder timing', value: '5 days before, due day' },
    ],
    workflow: [
      'Each client’s repayments sit together under one borrower record.',
      'The relationship manager edits the draft before it is approved.',
      'The agent answers questions about who is late and by how much.',
    ],
    sample: { name: 'Amina', company: 'Crescent SME Finance', invoice: 'SME-3021', amount: 'PKR 240,000' },
  },
  {
    id: 'installment',
    title: 'Instalment retail',
    tagline: 'Payment reminders for electronics, solar and consumer goods.',
    facts: [
      { label: 'Typical cycle', value: 'Monthly' },
      { label: 'Suggested channel', value: 'Green-API' },
      { label: 'Reminder timing', value: '3 days before, 2 days late' },
    ],
    workflow: [
      'Each contract is linked to the buyer’s WhatsApp number.',
      'Friendly reminders go out three days before the due date.',
      'Failed numbers are shown at once, so staff can call instead.',
    ],
    sample: { name: 'Hamza', company: 'Metro Instalments', invoice: 'MTI-1182', amount: 'PKR 24,500' },
  },
  {
    id: 'trade',
    title: 'Trade credit',
    tagline: 'Keep dealer credit lines current without straining the relationship.',
    facts: [
      { label: 'Typical cycle', value: '15 or 30 days' },
      { label: 'Suggested channel', value: 'Meta Cloud API' },
      { label: 'Reminder timing', value: 'Due day, 3 days late' },
    ],
    workflow: [
      'Dealers receive a message naming the exact invoice and amount.',
      'Sales leads adjust the tone for important accounts.',
      'A paid invoice leaves the queue, so nobody is chased twice.',
    ],
    sample: { name: 'Northline team', company: 'Crescent Trade Credit', invoice: 'TRD-552', amount: 'PKR 240,000' },
  },
]

type Sample = LendingProfile['sample']

export const CADENCE: { when: string; title: string; status: string; tone: StatusTone; text: (sample: Sample) => string }[] = [
  {
    when: '5 days before',
    title: 'Gentle heads-up',
    status: 'Upcoming',
    tone: 'info',
    text: (s) => `Hello ${s.name}, a quick heads-up from ${s.company}: ${s.amount} on ${s.invoice} is due in 5 days. Nothing is needed today.`,
  },
  {
    when: 'Due today',
    title: 'Payment notice',
    status: 'Due today',
    tone: 'warning',
    text: (s) => `Hello ${s.name}, ${s.amount} on ${s.invoice} is due today. Please share your deposit confirmation once it is sent. Thank you, ${s.company}.`,
  },
  {
    when: '3 days late',
    title: 'Courteous follow-up',
    status: 'Overdue',
    tone: 'danger',
    text: (s) => `Dear ${s.name}, our records show ${s.amount} on ${s.invoice} is 3 days past due. Please confirm your payment, or reply if you need more time. ${s.company}`,
  },
  {
    when: 'Still late',
    title: 'Ask what happened',
    status: 'Survey',
    tone: 'neutral',
    text: (s) => `Hello ${s.name}, we would like to understand the delay on ${s.invoice}. What is holding up the payment, and when do you expect to pay? ${s.company}`,
  },
]
