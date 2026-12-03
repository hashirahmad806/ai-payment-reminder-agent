# PayPulse Flutter App — Full Product Specification (`product.md`)

**Product:** PayPulse Mobile (Android & iOS)  
**Shared Backend:** PayPulse FastAPI Service (`https://ai-payment-reminder-agent.onrender.com`)  
**Companion Web Console:** `https://paypulse-omega.vercel.app/`

---

## 1. Vision

Give business operators, accounts-receivable teams, and finance approvers a calm, reliable mobile command center for payment collection—where LangChain AI handles invoice classification, drafting, and conversational lookups, while human reviewers keep 100% control before any WhatsApp message leaves the business.

---

## 2. Target Users

| User Segment | Context of Use | Core Need |
| :--- | :--- | :--- |
| **Owner / Solo Operator** | Checking collections morning & evening on mobile | Fast overview of overdue `PKR`, 1-tap drafts, quick template sends |
| **Finance Reviewer / Manager** | Approving team-generated reminders on the move | Audit exact message text & invoice amount before WhatsApp dispatch |
| **Operations / Support Coordinator** | Answering ad-hoc customer balance questions | Instant AI Agent queries with legible customer & invoice tables |

---

## 3. Full Feature List

### 3.1 Connection, Auth & Service Readiness
- Persistent configurable backend URL (`https://ai-payment-reminder-agent.onrender.com` default + localhost/LAN preset for testing).
- Encrypted `X-API-Key` storage (`APP_API_KEY`) using OS secure enclave.
- Real-time readiness indicator showing DB status, configured LLM (`groq · openai/gpt-oss-120b`), and WhatsApp configuration.
- Graceful cold-start recovery state for Render free-tier wakeups.

### 3.2 Collections Dashboard (`Overview`)
- Total outstanding balance (`PKR`, formatted with tabular figures).
- KPI tiles: Total Payments, Overdue Count, Pending Human Approval, Approved Ready to Send.
- Visual breakdown chips for payment statuses (`pending`, `overdue`, `paid`) and reminder lifecycle (`pending`, `approved`, `sent`, `failed`, `rejected`, `mock_sent`).
- Quick actions: Pull-to-refresh all data, Generate Pending Drafts, Launch Dry-Run Batch.

### 3.3 Due Queue & Classification
- Live server-classified unpaid queue: `All`, `Overdue`, `Due Today`, `Upcoming` (`GET /payments/due`).
- Configurable `upcoming_days` stepper (`0–90`, default `3`).
- Duplicate-safe batch draft generation (`POST /reminders/drafts` surfacing `new_reminders` vs `skipped_duplicates`).

### 3.4 Human-Gated Reminder Approval & WhatsApp Dispatch
- Status-filtered reminder feed (`all`, `pending`, `approved`, `failed`, `sent`, `rejected`, `mock_sent`) with expandable message draft previews.
- **Explicit Confirmation Sheet (`POST /reminders/{id}/approval`):**
  - Displays customer phone, invoice ID, `PKR` amount, due date, and full generated WhatsApp text.
  - Approval/rejection buttons remain gated until reviewer explicitly toggles confirmation (`reviewer_confirmed: true`).
  - Failed reminders expose a dedicated **Re-approve for Retry** path (`allow_retry_failed: true`).
- **WhatsApp Dispatch Sheet (`POST /reminders/send`):**
  - Always defaults to **Dry-Run Preview** (`dry_run: true`) to prevent accidental live messages.
  - Supports **Single Reminder** or **All Approved Reminders**.
  - Supports **Reminder Text** (24h window) vs **Meta Template** (e.g., `Use hello_world` + locale `en_US`).
  - Displays transparent Meta Cloud API notices clarifying synchronous acceptance (`wamid`) vs customer-window template rules, plus itemized success/error rows.

### 3.5 Customers Directory & Invoice Ledger
- Instant debounced search across `customer_id`, `full_name`, `phone`, and `email` (`GET /customers?q=...`).
- Drill-down **Customer Ledger Sheet** listing every invoice (`payment_id`, `invoice_number`, `PKR` amount, `due_date`, `status`, `paid_date`) and quick jump to customer reminders or AI chat.

### 3.6 Streaming AI Payment Assistant (`Agent Chat`)
- SSE streaming via `POST /agent/chat/stream` with automatic fallback to `POST /agent/chat` if SSE fails.
- Live collapsible **Step Execution Timeline** inside assistant bubbles (`Thinking...` -> `Running lookup_customer_tool` -> elapsed time -> `Composing response...`).
- Crisp horizontally scrollable Markdown table cards inside assistant messages so tabular lists never break layout on 360dp–430dp phones.
- Conversation history compaction (`<= 6` plain-text turns) aligned with Groq TPM budgets, plus quick starter prompts & `Clear Chat`.

---

## 4. User Roles & User Flows

### User Roles
- **Operator / Approver (MVP Role):** Authenticated via `X-API-Key`; can inspect data, generate drafts, explicitly approve/reject/retry reminders, run dry-runs/live sends, and chat with AI.
- **Future Role Split (Post-MVP):** `Read-Only Auditor`, `Draft Creator`, `Dispatch Approver`.

### Core User Flows
1. **First-Time Connection Flow (`S01 -> S02 -> S03`):**
   Splash pings `/health` -> if `401` (`api_key_protected: true`), opens Connection Sheet -> user pastes `X-API-Key` -> taps `Test /health & Auth` -> saves & loads Overview.
2. **Draft-Approve-Dispatch Happy Flow (`S03 -> S05 -> S06 -> S07 -> S08`):**
   Overview -> Due Queue (`Overdue`) -> `Create Pending Drafts` -> Reminders (`Pending`) -> tap card -> `Approve` sheet (`reviewer_confirmed = true`) -> `Dispatch` sheet (`Dry-Run` verify -> switch `Live WhatsApp Send` + `Meta Template` `hello_world` -> Send -> view `wamid`).
3. **Failed Reminder Retry Flow (`S06 -> S09 -> S07 -> S08`):**
   Reminders (`Failed`) -> read Meta diagnostic alert card -> tap `Re-approve for Retry` -> switch to `Meta Template` (`hello_world`) -> dispatch.
4. **Customer Inquiry via AI Agent (`S12`):**
   Agent Chat -> tap quick chip `"Any detail about Awais"` -> watch live SSE steps -> inspect Customer + Payment Markdown tables -> tap prompt `"Approve 13"` when ready.
5. **Cold-Start / Network Failure Flow (`S13`):**
   Render waking or offline -> clear skeleton + waking banner (`"Backend waking up..."`) + `Retry` or `Edit Connection URL` button.

---

## 5. Future Ideas (Post-MVP)
- **Live Webhook Status Sync (`delivered` / `read` / `131047` / `131030`):** Surface real Meta delivery failures captured by backend webhooks (`app/main.py` `/webhooks/whatsapp`).
- **Biometric Approval Gate:** Require Face ID / fingerprint before confirming `Live WhatsApp Send`.
- **Dark Mode Palette Variant:** Matching Slate `#0F172A` surface tokens as an optional user preference.
- **Push Notifications & Scheduled Digests:** Daily 9 AM overdue summary alert via FCM once backend webhook & scheduler notifications are added.

---

## 6. Risks & Limits

| Risk / Limit | Why It Matters | Planned Mitigation |
| :--- | :--- | :--- |
| **Meta `200 + wamid` != WhatsApp App Delivery** | Free-form text outside a 24h reply window is queued (`200`), then dropped asynchronously by Meta unless webhooks track it | Warn in Dispatch UI about the 24h rule, promote `Meta Template` (`hello_world` / approved templates), and track webhook issue on backend. |
| **Render Free-Tier Cold Starts (up to ~50s)** | App may look broken on first daily launch | Dedicated waking-up UI state, `45s` connect timeout, automatic retry CTA. |
| **Groq Free-Tier 8,000 TPM Limit** | Long multi-turn histories trigger `413` / `429` | Cap client history sent per turn (`<= 6` recent messages) and render actionable cooldown notice on `429`. |
| **Sensitive `APP_API_KEY` Exposure** | Key gives write/dispatch access to live reminders | Store exclusively in `flutter_secure_storage` (never plain prefs or logs). |
| **No Local Multi-User Auth Yet** | Anyone holding `APP_API_KEY` shares operator rights | Enforce HTTPS (`Render`) and clear Key reset option inside Connection Sheet. |
