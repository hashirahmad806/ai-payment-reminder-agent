# PayPulse Flutter App — MVP Scope (`mvp.md`)

**Goal:** Ship a focused mobile control console in 3–4 weeks connected to the existing PayPulse FastAPI backend (`https://ai-payment-reminder-agent.onrender.com`).

---

## 1. The One Problem I Solve

Business owners and finance reviewers manage unpaid invoices and WhatsApp reminders from Excel/web consoles that require sitting at a desktop. When away from a desk, they cannot quickly check overdue accounts, explicitly approve reminder drafts, test-send safely via WhatsApp, or query the AI payment assistant without squinting at wide desktop tables.

---

## 2. Four Core Features

1. **Secure Backend Connection & Portfolio Overview**
   - Connect to the FastAPI backend (`Render` URL or local dev), store `X-API-Key` securely on device, verify `/health`, and inspect outstanding `PKR` totals plus payment/reminder counts.
2. **Overdue Queue & Duplicate-Safe Draft Generation**
   - Filter unpaid invoices (`Overdue`, `Due Today`, `Upcoming`), pick the look-ahead window, and create pending WhatsApp drafts in one tap without creating duplicates.
3. **Human-Gated Approval & WhatsApp Dispatch**
   - Review full message text, require explicit reviewer confirmation (`reviewer_confirmed: true`) to approve/reject or re-approve a failed reminder, run a zero-cost **Dry-Run Preview**, and dispatch live via **Reminder Text** or **Meta Template** (`hello_world` / approved templates).
4. **Customer Ledger & Real-Time Streaming AI Assistant**
   - Search customers by name/ID/phone/email, inspect invoice history, and chat with the LangChain agent over SSE (`status` -> `tool_start` -> `tool_done` -> `token` streams) with crisp horizontally scrollable data tables.

---

## 3. What Is NOT Included Yet

- Multi-tenant authentication, user registration, or role-based permissions beyond `X-API-Key`.
- Customer-facing mobile app (this app is strictly for the operator/reviewer).
- Offline SQLite write-sync queue (live API + pull-to-refresh only for MVP).
- Direct WhatsApp Web / push notifications (push alerts wait until backend Meta webhooks land).
- Excel `.xlsx` upload or invoice editing inside mobile (read/draft/approve/dispatch workflow only).
- Dark theme toggle (Light Emerald Ledger theme first for 3–4 week speed).

---

## 4. Minimum List of Screens (11 Core Screens/Sheets + States)

1. `S01` **Splash & Health Boot** — Branded launch check pinging `/health`.
2. `S02` **Connection & `X-API-Key` Sheet** — Base URL & encrypted `APP_API_KEY` setup (`401` entry/settings).
3. `S03` **Overview Screen** *(Tab 1)* — KPIs, status breakdown, `Create Drafts`, quick dispatch, plus `S04` empty first-run card.
4. `S05` **Due Queue Screen** *(Tab 2)* — `All / Overdue / Due Today / Upcoming` invoices & `Create Pending Drafts`.
5. `S06` **Reminders Queue Screen** *(Tab 3)* — Filterable reminder history & retry banner (`S09` failed card state).
6. `S07` **Human Approval Bottom Sheet** — Draft message preview + mandatory confirmation toggle (`Approve` / `Reject`).
7. `S08` **WhatsApp Dispatch Bottom Sheet** — `Dry-Run` vs `Live` toggle, `Reminder Text` vs `Meta Template` (`hello_world`), itemized `wamid` summary.
8. `S10` **Customers Search Screen** *(Tab 4)* — Search customers + `S11` Customer Ledger sheet (`INV-...`, status, `PKR`).
9. `S12` **AI Agent Chat Screen** *(Tab 5)* — Live SSE tool execution timeline + formatted data tables.
10. `S13` **Backend Waking / Error View** — Render cold-start loader (`45s` tolerant) and inline retry/auth recovery.

---

## 5. Demo Script (What I Will Show in 3 Minutes)

1. **Launch & Connect (`S01 -> S02 -> S03`):** Open app, test `/health` with `X-API-Key`, show live `PKR` outstanding totals pulled from Render.
2. **Draft Queue (`S05`):** Filter `Overdue`, tap **Create Pending Drafts**, show duplicate-safe count toast.
3. **Human Approval & Safe Send (`S06 -> S07 -> S08`):** Open a pending reminder, check the confirmation box, approve, run **Dry-Run Preview**, then switch to **Meta Template (`hello_world`)** and inspect the returned `wamid`.
4. **Customer & AI Agent (`S10 -> S12`):** Search `Awais Ahmad` (`C022`), then switch to **AI Agent** and ask `"any detail about Awais"` to show live `lookup_customer_tool` -> `get_customer_payments_tool` SSE streaming and structured table output.
