# PayPulse Agentic SaaS & Multi-Company Loan Dashboard — Design & Architecture Plan

> **Status:** Stage 1 (Design Plan) Approved · Stage 2 ([design/index.html](../design/index.html) Interactive Visual Prototype) Built & Verified · Stage 3 (Production Implementation) Upcoming.

### Locked Architectural Decisions

| Decision Area | Confirmed Selection | Impact on Design Prototype & Build |
| :--- | :--- | :--- |
| **Google Integrations** | **Full Google Stack** | Showcase and wire **Google Gemini** LLM option, **Google Sheets** loan sync, **Google Sign-In (OAuth 2.0)**, and **Gmail** fallback notices alongside Groq/OpenAI & WhatsApp |
| **Public Website Polarity** | **Editorial Daylight + Obsidian AI Panels** | Light `#F7F8FA` editorial pages (`#FFFFFF` cards, `#059669` Emerald CTAs) paired with `#0F172A` Obsidian dark interactive AI trace / simulator panels |
| **Company Access & Isolation** | **Full Company Accounts** | Sign-in screen, guided company onboarding wizard, RBAC memberships, and strictly scoped company databases for borrowers, loans, returns, and WhatsApp settings |

---

## 1. Executive Summary & Current Baseline

PayPulse currently operates at `https://paypulse-omega.vercel.app/` (backed by FastAPI at `https://ai-payment-reminder-agent.onrender.com`) as a **single-workspace operations console** with 5 hash-routed views (`overview`, `due-queue`, `reminders`, `customers`, `agent`).

### Current Production Baseline vs. Target Agentic SaaS Platform

| Dimension | Current Production Baseline | Target Agentic SaaS Platform |
| :--- | :--- | :--- |
| **Public Website** | Direct entry into single operator console (`#overview`) | Full multi-page public marketing & capability showcase (Homepage, Capabilities, Google & Channel Integrations, Lending Solutions, Workspace Access) |
| **Tenant Model** | Global single database (`customers`, `payments`, `reminders`, single `X-API-Key`) | **Strict per-company isolation**: each registered lending company has its own dashboard, borrowers, loans, AI context, and messaging credentials |
| **Domain Data** | Invoice-centric (`Customer`, `Payment`, `Reminder`) | **Loan & Return centric**: `Company`, `User`, `Customer` (Borrower), `Loan` (principal, return amount, schedule, status), `Payment` (installment/return), `Reminder` |
| **AI & Google Stack** | Groq (`openai/gpt-oss-120b`) / OpenAI (`gpt-4o-mini`) + Google Fonts | Selectable **Google Gemini** engine + **Google Sheets** loan sync + **Google Sign-In (OAuth 2.0)** + **Gmail** fallback alongside existing LLMs |
| **Messaging Stack** | Live **Green-API** WhatsApp + **Meta Cloud API** + `Sync Delivery` + webhooks | Preserved & exposed **per company**, allowing each business to connect its own WhatsApp sender and verify receipts |

---

## 2. Design System & Visual Direction

Reconciling the older dark/amber draft (`design-system/paypulse-reminder-console/MASTER.md`) with the shipped UI system (`frontend/src/styles/tokens.css` and `CLAUDE.md`):

1. **Color Palette (`tokens.css` Foundation):**
   - **Primary Canvas:** `#F7F8FA` (Light Editorial) with `#FFFFFF` elevated surfaces and `#0F172A` Slate Ink headings.
   - **Signature Accent:** `#059669` Emerald (`--color-primary`), `#047857` hover, `#ECFDF5` soft highlights, `#065F46` ink contrast.
   - **Contrast Showcase Surfaces (Gemini Hero / Interactive Trace Panels):** Deep `#0F172A` Obsidian showcase panels inside key daylight sections so streaming AI reasoning traces, telemetry, and loan workflow states stand out clearly with `#059669` Emerald highlights.
   - **Semantic Status:** Emerald (`#059669` Sent/Delivered/Settled), Sky (`#0284C7` Upcoming/Info), Amber (`#D97706` Queued Unconfirmed / Due Today), Crimson (`#DC2626` Overdue / Failed).
2. **Typography (`frontend/index.html`):**
   - Headings: **`Plus Jakarta Sans`**
   - Body: **`IBM Plex Sans`**
   - Financial Numbers, Loan IDs & Trace Logs: **`JetBrains Mono`** with tabular numerals (`tabular-nums`).
3. **Layout & Interaction Craft:**
   - **Zero generic 3-equal-card grids** and zero purple-pink AI gradients.
   - **Asymmetric Editorial Split Hero**, **Interactive 6-Stage Pipeline Rail**, **Asymmetrical Bento Grids**, Double-Bezel framed showcase cards, and Button-in-Button primary CTAs.
   - Fluid `min-h-[100dvh]` layouts, keyboard `:focus-visible` outlines, `>= 44x44px` mobile touch targets, and `prefers-reduced-motion` compliance.

---

## 3. Site Map & Page Architecture

- **Public Homepage (`/` / `#/`):** Asymmetric Split Hero + Live Interactive Agent Simulator (`Overdue Loan Scan`, `Due Today Reminder`, `Google Sheets Sync`, interactive `Approve & Dispatch`), 6-Stage Autonomous Recovery Loop Stepper, Asymmetrical Bento (`Loan & Return Engine`, `Human Gate Shield`, `Honest Delivery Telemetry`, `Multi-Company Tenant Isolation`), Google Stack + WhatsApp Ecosystem band, Role Switcher.
- **Agent Capabilities (`#/platform`):** Streaming SSE reasoning trace explainer (`POST /agent/chat/stream`), SQL grounding & idempotency guardrails, and Capability Matrix.
- **Google & Messaging Integrations (`#/integrations`):** Full Google Stack (Gemini LLM, Google Sheets Two-Way Loan Sync mapping, Google Sign-In OAuth 2.0, Gmail fallback) alongside Green-API Direct WhatsApp and Meta Cloud API.
- **Lending Teams & Solutions (`#/solutions`):** Vertical blueprints (`Microfinance`, `SME Working Capital`, `Installment Retail / BNPL`, `B2B Trade Credit`) + interactive Return Cadence Simulator (`T-5 Days` -> `Due Today` -> `T+3 Overdue` -> `T+10 Escalation`).
- **Company Login & Onboarding (`#/login`, `#/onboarding`):** Google OAuth / Email sign-in plus interactive company provisioning wizard.
- **Isolated Per-Company Loan Dashboard (`#/app/overview`, `#/app/borrowers`, `#/app/due-queue`, `#/app/reminders`, `#/app/agent`, `#/app/settings`):** Company switcher isolating Borrowers, Loans & Return Schedules, Due Windows, Reminders & Delivery Sync, Company AI Agent Copilot, and Company Integrations/Settings.

---

## 4. Technical Multi-Tenancy & Staged Delivery Roadmap

### Data Isolation Blueprint (Planned for Stage 3)
- **New Entities:** `companies` (workspace profile, slug, currency, provider/AI config) and `users` / `company_memberships` (RBAC roles: `owner`, `operator`, `viewer`).
- **Tenant-Scoped Core Entities:**
  - `customers` -> adds `company_id` foreign key + borrower notes/ID reference.
  - `loans` *(new table)* -> `loan_id`, `company_id`, `customer_id`, `loan_reference`, `principal_amount`, `return_amount`, `currency`, `disbursed_date`, `due_date`, `installment_label`, `status`.
  - `payments` -> adds `company_id` + optional `loan_id` link so installments and invoice data coexist cleanly with zero regressions.
  - `reminders` -> adds `company_id` + optional `loan_id` link so webhooks, sync, and approval gates isolate per tenant.
- **API & Agent Isolation:** Backend queries, reports, webhooks, and LangChain agent tools derive `company_id` from authenticated tenant context and enforce tenant boundaries at the service & SQL query layer.

### Staged Execution Sequence

| Stage | Deliverable | Status |
| :--- | :--- | :--- |
| **Stage 1** | Design & Architecture Plan (`design_plan.md` / `docs/saas_design_plan.md`) | **Approved & Committed** |
| **Stage 2** | Interactive HTML/CSS Visual Design Prototype (`design/`) verified at `1440px` & `390px` | **Completed & Pushed** |
| **Stage 3** | Production Backend (multi-company DB, Google Gemini/Sheets/OAuth/Gmail) + React Router v7 public site & per-company dashboard | **Next Step (Upon Visual Design Sign-Off)** |
