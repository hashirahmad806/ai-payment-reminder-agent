# PayPulse Flutter App — Design System & Complete Screen Flow (`design.md`)

**Design Identity:** **Emerald Ledger Mobile** — one cohesive palette, one card style, one button height (`48dp`), one bottom navigation bar, zero emojis, consistent with `frontend/src/styles/tokens.css` and adapted to **Poppins**.

---

## 1. Brand Colors (Hex)

| Role | Token | Hex | Usage |
| :--- | :--- | :--- | :--- |
| **Brand Primary** | `emeraldPrimary` | `#059669` | Primary CTAs, active nav icon/label, focus ring, live indicators |
| **Primary Pressed** | `emeraldDark` | `#047857` | Button press highlight |
| **Primary Soft** | `emeraldSoft` | `#ECFDF5` | `sent` / `healthy` / `paid` pill fill, active chip background |
| **Primary Ink** | `emeraldInk` | `#065F46` | Text inside soft Emerald pills |
| **App Canvas** | `canvas` | `#F7F8FA` | Page scaffold background across all screens |
| **Card / Sheet Surface** | `surface` | `#FFFFFF` | All cards, bottom sheets, bottom bar, assistant bubbles |
| **Subtle Surface** | `surfaceSubtle` | `#F3F4F6` | Search fields, segmented tracks, table headers, step log boxes |
| **Border Hairline** | `border` | `#E5E7EB` | `1dp` borders on all cards, inputs, tables, and dividers |
| **Ink Primary** | `ink` | `#0F172A` | Page titles, metrics, operator chat bubble fill (`#0F172A`), table text |
| **Ink Secondary** | `inkSecondary` | `#334155` | Body text, draft preview copy |
| **Ink Muted** | `inkMuted` | `#64748B` | Captions, subtitles, inactive nav items |
| **Ink Subtle** | `inkSubtle` | `#94A3B8` | Input placeholders, disabled icons |
| **Danger / Overdue** | `danger` / `dangerSoft` / `dangerBorder` / `dangerInk` | `#DC2626` / `#FEF2F2` / `#FECACA` / `#991B1B` | `overdue`, `failed`, `rejected`, `401` errors |
| **Warning / Pending** | `warning` / `warningSoft` / `warningBorder` / `warningInk` | `#D97706` / `#FFFBEB` / `#FDE68A` / `#92400E` | `pending`, `due_today`, live send warning alert |
| **Info / Approved** | `info` / `infoSoft` / `infoBorder` / `infoInk` | `#0284C7` / `#F0F9FF` / `#BAE6FD` / `#075985` | `approved`, `upcoming`, `dry_run` preview |

---

## 2. Typography — **Poppins** + **JetBrains Mono**

- **UI Font Family:** **`Poppins`** (`400` Regular, `500` Medium, `600` SemiBold, `700` Bold) via `google_fonts`.
- **Numeric / Code Font:** **`JetBrains Mono`** (`500` Medium, `600` SemiBold) with `FontFeature.tabularFigures()` for `PKR` totals, invoice IDs, phone numbers, elapsed tool durations, and WhatsApp `wamid` IDs.

| Token | Font & Weight | Size / Height | Usage |
| :--- | :--- | :--- | :--- |
| `kpiHero` | Poppins Bold (`700`) | `26sp / 1.2` | Hero total outstanding `PKR` amount |
| `screenTitle` | Poppins SemiBold (`600`) | `19sp / 1.3` | Top app bar title & sheet titles |
| `cardTitle` | Poppins SemiBold (`600`) | `15sp / 1.35` | Customer names, KPI headers, section headers |
| `body` | Poppins Regular (`400`) | `14sp / 1.5` | Descriptions, draft messages, AI agent prose |
| `buttonLabel` | Poppins SemiBold (`600`) | `14sp / 1.0` | All primary & secondary buttons |
| `caption` | Poppins Medium (`500`) | `12sp / 1.35` | Helper labels, filter chips, metadata |
| `badge` | Poppins SemiBold (`600`) | `11sp / 1.1` | Status pills & bottom nav labels |
| `mono` | JetBrains Mono Medium (`500`) | `12sp / 1.35` | `INV-2026-022`, `+92 329 422 2504`, table amounts, `wamid` |

---

## 3. Spacing & Radius Rules (8dp Grid)

- **Spacing Scale:**
  - `xs = 4dp` (badge dot-to-text gap, tiny metadata spacing)
  - `sm = 8dp` (inline chips, icon-to-label gap, tight vertical stacks)
  - `md = 12dp` (gap between list cards, form label-to-input gap `8dp`)
  - `lg = 16dp` (screen horizontal gutter `16dp`, card internal padding `16dp`)
  - `xl = 24dp` (section breaks, modal sheet top/bottom vertical padding)
- **Border Radius Scale:**
  - `radiusSm = 8dp` (filter chips, small inline step rows, code boxes)
  - `radiusMd = 10dp` (buttons, text inputs, inner banners)
  - `radiusLg = 14dp` (all cards and chat surfaces — **one unified card radius**)
  - `radiusSheet = 20dp` (top corners of modal bottom sheets)
  - `radiusPill = 999dp` (all status badges & segmented capsules)

---

## 4. Component Specifications

1. **Buttons (Unified Height = `48dp`):**
   - **Primary Button:** `#059669` fill, `#FFFFFF` text, `48dp` height, `10dp` radius, zero heavy drop shadow; disabled state `#A7F3D0` fill.
   - **Secondary Button:** `#FFFFFF` fill, `1dp` `#D1D5DB` border, `#0F172A` text, `48dp` height, `10dp` radius.
   - **Danger Outline Button:** `#FEF2F2` fill, `1dp` `#FECACA` border, `#991B1B` text, `48dp` height, `10dp` radius.
   - **Compact Card Action Button:** `40dp` height (with `48dp` touch wrapper padding), used only inside dense reminder list rows (`Review`, `Dispatch`, `Retry`).
2. **Cards (`PayPulseCard`):**
   - **One unified card style everywhere:** `#FFFFFF` background, `1dp` solid `#E5E7EB` border, `14dp` corner radius, `16dp` padding, ultra-light shadow (`0 1px 3px rgba(15,23,42,0.04)`).
3. **Inputs & Search Bars (`48dp` Height):**
   - Label always placed `6dp` above input (`12sp` SemiBold `#334155`).
   - `#FFFFFF` fill (or `#F3F4F6` on search inputs), `1dp` `#E5E7EB` border (`#059669` `1.5dp` on focus), `10dp` radius, `14dp` horizontal padding.
   - Inline error message `12sp` `#DC2626` right beneath the field when validation/`401` fails.
4. **Bottom Navigation (`68dp` + Safe Area Inset):**
   - Present on all 5 primary screens (`S03`, `S05`, `S06`, `S10`, `S12`), white `#FFFFFF` fill with `1dp` top border `#E5E7EB`.
   - Exactly **5 items** (`11sp` label, `22dp` icon):
     1. **Overview**
     2. **Due**
     3. **Reminders**
     4. **Customers**
     5. **Agent**
   - Active tab shows `#059669` icon + `#059669` SemiBold text over `#ECFDF5` pill indicator; inactive tabs show `#64748B`.
5. **Bottom Sheets (Modals):**
   - Centered top handle (`36dp × 4dp` `#D1D5DB`), `20dp` top radius, `#FFFFFF` surface, keyboard-aware bottom inset, single clear title + close `X` icon button.
6. **Status Pills (`StatusBadge`):**
   - Pill (`999dp`), `6dp` colored circle + concise uppercase/title label (`Overdue`, `Due Today`, `Upcoming`, `Pending`, `Approved`, `Sent`, `Failed`, `Rejected`, `Paid`).

---

## 5. Icon Style

- **Icon Family:** **Phosphor Icons** (`phosphor_flutter`) — uniform clean stroke (`Regular` for inactive nav & actions, `Fill` for active nav indicator, check circles, and warning/status alert icons).
- **Anti-Emoji Rule:** Never use emojis anywhere in screens, badges, empty states, or buttons.

---

## 6. Complete Screen Flow & Screen Inventory (`S01` -> `S13`)

```text
S01 Splash (/health check)
 ├──[Needs X-API-Key (401) or Config]──► S02 Connection & API Key Sheet ──► S03 Overview
 ├──[Waking / Offline / Timeout]───────► S13 Cold-Start / Error View ──(Retry)──► S03 Overview
 └──[Healthy]──────────────────────────► S03 Overview (or S04 Empty First-Run State)
                                            │
    ┌───────────────────┬───────────────────┼───────────────────┬───────────────────┐
    ▼                   ▼                   ▼                   ▼                   ▼
S03 Overview       S05 Due Queue       S06 Reminders       S10 Customers       S12 AI Agent
 (Tab 1)            (Tab 2)             (Tab 3)             (Tab 4)             (Tab 5)
    │                   │                   ├──► S07 Approval   └──► S11 Customer   (SSE Stream +
    │                   │                   │    Sheet               Ledger Sheet    Data Tables)
    └─► Quick Actions   └─► Create Drafts   ├──► S08 Dispatch
                            (toast -> S06)  │    Sheet (Dry-Run / Live / Template)
                                            └──► S09 Failed Card Alert ──► Re-approve ──► S08
```

### Every Screen & Its Main Action

| ID | Screen / Sheet Name | Screen Type | Main Action (Primary CTA) |
| :--- | :--- | :--- | :--- |
| `S01` | **Splash & Health Boot** | Launch screen | Auto-verify Render `/health` & `/` and route user safely. |
| `S02` | **Connection & `X-API-Key` Sheet** | Bottom Sheet / Onboarding | Enter Base URL & `X-API-Key` and tap **`Test /health & Save`**. |
| `S03` | **Overview Dashboard** *(Tab 1)* | Primary Tab Screen | Review `PKR` outstanding & KPIs and tap **`Create Pending Drafts`**. |
| `S04` | **Overview — Empty State** | First-run state inside Tab 1 | Trigger initial **`Scan Unpaid Invoices`** draft creation. |
| `S05` | **Due Queue** *(Tab 2)* | Primary Tab Screen | Filter overdue/due-today/upcoming invoices and **`Generate Drafts`**. |
| `S06` | **Reminders Queue** *(Tab 3)* | Primary Tab Screen | Filter reminders by status and open **`Review & Approve`** or **`Dispatch`**. |
| `S07` | **Human Approval Sheet** | Modal Bottom Sheet | Confirm draft message (`reviewer_confirmed = true`) and **`Approve Reminder`**. |
| `S08` | **WhatsApp Dispatch Sheet** | Modal Bottom Sheet | Run **`Dry-Run Preview`** then **`Send Live WhatsApp`** (with `Meta Template` option). |
| `S09` | **Failed Reminder Recovery** | State inside `S06`/`S08` | Inspect failure reason and tap **`Re-approve for Retry`**. |
| `S10` | **Customers Directory** *(Tab 4)* | Primary Tab Screen | Search customers by name, ID, phone, or email to inspect accounts. |
| `S11` | **Customer Ledger Sheet** | Modal Bottom Sheet | View all invoices & paid statuses for one customer; jump to reminders/chat. |
| `S12` | **AI Payment Assistant** *(Tab 5)* | Primary Tab Screen | Send natural-language query and inspect live SSE steps + Markdown tables. |
| `S13` | **Backend Waking / Error View** | Recovery / Overlay State | Recover from Render cold start (`~45s`), `401` auth error, or offline loss via **`Retry`**. |
