# Design System & UI Integration Rules (`CLAUDE.md`)

> Figma MCP & Google Stitch Integration Guide for **PayPulse — AI WhatsApp Payment Reminder Agent**  
> Backend API: FastAPI (`app/main.py` / `https://ai-payment-reminder-agent.onrender.com/`) · Frontend: React 19 + TypeScript + Tailwind CSS v4 (`frontend/`) · Stitch Project: `projects/14326995310493501227` (`Emerald Ledger Design System`, `assets/2872023634802419082`).

---

## 1. Design System Structure

### 1.1 Token Definitions

Design tokens are maintained across two synchronized sources:

1. **Runtime CSS Custom Properties** — Defined in [frontend/src/styles/tokens.css](frontend/src/styles/tokens.css) and mapped into Tailwind v4 `@theme` inside [frontend/src/index.css](frontend/src/index.css).
2. **Design System Spec & DTCG Reference** — Persisted under [design-system/paypulse-reminder-console/MASTER.md](design-system/paypulse-reminder-console/MASTER.md) and [design-system/paypulse-reminder-console/tokens.json](design-system/paypulse-reminder-console/tokens.json), calibrated to Google Stitch `Emerald Ledger Design System` (`LIGHT` mode, `ROUND_TWELVE`, `#059669` primary Emerald).

#### Core Tokens ([frontend/src/styles/tokens.css](frontend/src/styles/tokens.css))

```css
:root {
  --color-canvas: #f4f8f6;
  --color-surface: #ffffff;
  --color-surface-subtle: #edf3f0;
  --color-border: #dce6e1;

  --color-ink: #0d211b;
  --color-ink-secondary: #30453d;
  --color-ink-muted: #52665d;

  --color-primary: #059669;
  --color-primary-hover: #047857;
  --color-primary-soft: #ecfdf5;
  --color-primary-ink: #065f46;

  --color-danger: #dc2626;
  --color-warning: #d97706;
  --color-info: #0284c7;

  --font-heading: 'Bricolage Grotesque', system-ui, -apple-system, sans-serif;
  --font-body: 'IBM Plex Sans', system-ui, -apple-system, sans-serif;
  --font-mono: 'JetBrains Mono', ui-monospace, SFMono-Regular, monospace;

  --ease-out-snappy: cubic-bezier(0.22, 1, 0.36, 1);
}
```

#### Tailwind v4 `@theme` Mapping ([frontend/src/index.css](frontend/src/index.css))

```css
@import 'tailwindcss';
@import './styles/tokens.css';

@theme {
  --font-heading: 'Bricolage Grotesque', system-ui, -apple-system, sans-serif;
  --font-sans: 'IBM Plex Sans', system-ui, -apple-system, sans-serif;
  --font-mono: 'JetBrains Mono', ui-monospace, SFMono-Regular, monospace;
}
```

#### Token Transformation Rules for Figma / Stitch Sync
- **Colors:** Always bind Figma/Stitch fills and strokes to CSS custom properties (`var(--color-primary)`, `var(--color-surface)`, `var(--color-border)`) — never hardcode raw purple gradients or pure `#000000` black.
- **Numeric Financials:** All currency amounts (`PKR 401,500`), invoice IDs (`INV-2026-001`), phone numbers (`+92 3xx`), and counts MUST apply `font-mono tabular-nums`.
- **Pine and Marigold:** Dark public sections use the `--color-obsidian*` tokens, which are deep pine green. Marigold (`--color-wait`) means only "waiting for a person"; never use it as decoration.
- **Single Primary Accent Policy:** Keep `#059669` (Emerald) as the sole primary CTA color; reserve Crimson (`#DC2626`), Amber (`#D97706`), and Sky (`#0284C7`) strictly for semantic lifecycle status indicators (`overdue`/`failed`, `due_today`/`pending`, `sent`).

---

### 1.2 Component Library

UI primitives live in `frontend/src/components/ui/`, layout chrome in `frontend/src/components/layout/`, and domain workflow dialogs in `frontend/src/components/`:

| Component | Path | Responsibility & Variant Architecture |
| :--- | :--- | :--- |
| `Button` | [frontend/src/components/ui/Button.tsx](frontend/src/components/ui/Button.tsx) | Typed `variant` (`primary`, `secondary`, `danger`, `ghost`) and `size` (`sm`, `md`, `lg`) props with built-in `loading` spinner, `active:scale-[0.98]` press physics, and accessible `:focus-visible` outlines. |
| `Card` | [frontend/src/components/ui/Card.tsx](frontend/src/components/ui/Card.tsx) | Elevated `#FFFFFF` surface container with 1px `--color-border` hairline and `--shadow-card` diffusion shadow (`rounded-xl`). |
| `StatusBadge` | [frontend/src/components/ui/Badge.tsx](frontend/src/components/ui/Badge.tsx) | Semantic pill mapping reminder/payment statuses (`overdue`, `failed`, `due_today`, `pending`, `upcoming`, `approved`, `paid`, `sent`, `mock_sent`, `rejected`) to consistent hairline dot-badges (zero emojis). |
| `Modal` | [frontend/src/components/ui/Modal.tsx](frontend/src/components/ui/Modal.tsx) | `role="dialog"` / `aria-modal="true"` overlay with `Escape` and backdrop dismissal and `--ease-out-snappy` enter animation. |
| `SkeletonBlock` / `TableSkeleton` | [frontend/src/components/ui/Skeleton.tsx](frontend/src/components/ui/Skeleton.tsx) | Layout-matched shimmer placeholders replacing blocking full-page spinners. |
| `Sidebar` & `TopBar` | [frontend/src/components/layout/Sidebar.tsx](frontend/src/components/layout/Sidebar.tsx), [frontend/src/components/layout/TopBar.tsx](frontend/src/components/layout/TopBar.tsx) | Fixed 240px left rail on `lg+`, collapsible drawer below `1024px`, live Render `/health` indicator, `X-API-Key` lock state, sign-out control, and `Create Pending Drafts` primary CTA. |
| `LoginPage` | [frontend/src/pages/LoginPage.tsx](frontend/src/pages/LoginPage.tsx) | Split-panel auth gate with an Obsidian deployment-pulse showcase and daylight key card. Verifies `X-API-Key` against `/health` + `/reports/summary`, supports dev proxy/Render URL switching, and only gates deployments whose root payload reports `api_key_protected=true`. |
| Workflow Modals | `ConnectionModal.tsx`, `ApprovalModal.tsx`, `DispatchModal.tsx` | Form-keyed subcomponents (`key` remounting instead of `useEffect` state resets) enforcing `reviewer_confirmed=true`, `allow_retry_failed=true`, and safe `dry_run=true` defaults. |
| `MarkdownMessage` | [frontend/src/components/MarkdownMessage.tsx](frontend/src/components/MarkdownMessage.tsx) | Safe JSX Markdown parser rendering financial data tables (aligned `PKR` / `font-mono` numeric columns + inline `StatusBadge` pills), lists, headings, code blocks, and streaming caret without raw pipe syntax. |

#### Component Pattern Example ([frontend/src/components/ui/Button.tsx](frontend/src/components/ui/Button.tsx))

```tsx
const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'bg-[var(--color-primary)] text-[var(--color-on-primary)] border border-transparent hover:bg-[var(--color-primary-hover)] shadow-xs',
  secondary:
    'bg-[var(--color-surface)] text-[var(--color-ink)] border border-[var(--color-border)] hover:bg-[var(--color-surface-subtle)]',
  danger:
    'bg-[var(--color-danger)] text-white border border-transparent hover:bg-red-700 shadow-xs',
  ghost:
    'bg-transparent text-[var(--color-ink-secondary)] border border-transparent hover:bg-[var(--color-surface-subtle)]',
}
```

- **Storybook Status:** No Storybook setup is included (`requirements` intentionally lean); component props are strictly typed via TypeScript and verified with `tsc -b` + `oxlint`.

---

### 1.3 Frameworks & Libraries

Defined in [frontend/package.json](frontend/package.json) and [frontend/vite.config.ts](frontend/vite.config.ts):

- **UI Framework:** React `^19.3.1` + React DOM `^19.3.1`
- **Language:** TypeScript `~7.0.2` (`verbatimModuleSyntax: true`, `noUnusedLocals: true`, `erasableSyntaxOnly: true` in [frontend/tsconfig.app.json](frontend/tsconfig.app.json))
- **Styling:** Tailwind CSS `^4.3.5` integrated via `@tailwindcss/vite` `^4.3.5` (no legacy `postcss.config.js` v3 plugin)
- **Icons:** `@phosphor-icons/react` `^2.1.10`
- **Build & Tooling:** Vite `^8.4.0` (`@vitejs/plugin-react` `^6.3.0`) + `oxlint` `^1.94.0` (`react`, `typescript`, `oxc` plugins with React Compiler checks enabled in [frontend/.oxlintrc.json](frontend/.oxlintrc.json))
- **3D and scrolling:** `three` draws one scene for each public page (`frontend/src/components/public/story/`; `stage3d.ts` runs them all, and each `*Scene.ts` holds only its own shapes and movement), loaded as its own file only when the device can show it. It must stay decorative (`aria-hidden`, the text says the same), draw only while something moves, and fall back to the still cards for reduced motion or no WebGL. `lenis` smooths mouse-wheel scrolling on public pages only, never in the workspace.
- **Motion choice:** `frontend/src/lib/motionPreference.ts` decides for CSS, 3D and scrolling. Style against `:root[data-motion='full']` or `'reduced'`, never `prefers-reduced-motion`, so the visitor's Play/Stop button always works.
- **Dev Proxy:** `/api` rewrites cleanly to `https://ai-payment-reminder-agent.onrender.com` in `vite.config.ts` so local UI development works seamlessly against Render without browser CORS friction.

---

### 1.4 Asset Management

- **Typography Assets:** Loaded cleanly via preconnected Google Fonts stylesheets in [frontend/index.html](frontend/index.html) (`Bricolage Grotesque` 600-800, `IBM Plex Sans` 400/500/600/700, `JetBrains Mono` 400/500/600/700).
- **Static Media & Optimization:** This console avoids heavy raster hero images or decorative bloat to keep cold-load bundles tiny (`vite build` chunks JS/CSS cleanly). Brand marks and status visuals use crisp vector SVG paths via `@phosphor-icons/react` rather than PNG assets or CDN-hosted icon sprites.
- **Figma Asset Imports:** When syncing new illustrations or brand assets from Figma (`download_assets`), place raster assets in `frontend/public/assets/` and vector icons directly as React components in `frontend/src/components/`.

---

### 1.5 Icon System

- **Exclusive Library:** All UI icons MUST be imported from `@phosphor-icons/react` (no Material Symbols fonts, no Unicode emojis in copy or markup).
- **Standard Weights & Sizing:**
  - Sidebar navigation links: `size={19}` with `weight="regular"`
  - Action buttons & status banners: `size={14}`–`size={18}` with `weight="bold"` or `weight="fill"`
  - Feature / empty-state badges: `size={20}`–`size={24}` with `weight="duotone"`
- **Icon Import Convention:**

```tsx
import { PaperPlaneTilt, ShieldCheck, WarningCircle } from '@phosphor-icons/react'

<Button icon={<ShieldCheck size={16} weight="bold" />}>Confirm & Approve</Button>
```

---

### 1.6 Styling Approach

- **Methodology:** Tailwind CSS v4 utility classes backed by CSS Custom Properties (`var(--color-*)`, `var(--font-*)`) — zero CSS Modules or runtime CSS-in-JS overhead.
- **Global Base Rules ([frontend/src/index.css](frontend/src/index.css)):**
  - Enforces `min-h-[100dvh]` and `overflow-x: hidden` to avoid iOS viewport jumps or horizontal scrollbars.
  - Enforces global `@media (prefers-reduced-motion: reduce)` fallbacks.
  - Uses lightweight `modalEnter` (`200ms`) and `fadeSlideUp` (`220ms`) keyframes animating strictly GPU-friendly `transform` and `opacity`.
- **Responsive Design:**
  - Desktop (`lg` >= `1024px`): Fixed 240px left navigation rail (`lg:pl-60`), 12-column asymmetrical bento (`lg:col-span-8` Ledger Hero + `lg:col-span-4` Pipeline Queue), and horizontal overflow-guarded data tables (`overflow-x-auto`).
  - Tablet / Mobile (`< 1024px`): Left rail collapses into an accessible slide-over drawer triggered by `TopBar`; bento grid stacks cleanly to 1 column (`grid-cols-1`).

---

### 1.7 Project Structure

```text
ai-payment-reminder-agent/
├── app/                              # FastAPI + LangChain + Meta WhatsApp Python backend
├── design-system/
│   └── paypulse-reminder-console/    # Generated UI/UX Pro Max specification (MASTER.md, tokens.css, tokens.json)
├── frontend/                         # Production React 19 + TypeScript + Vite SPA
│   ├── index.html
│   ├── vite.config.ts
│   └── src/
│       ├── styles/tokens.css         # Design tokens
│       ├── types/api.ts              # Backend API TypeScript contracts
│       ├── lib/
│       │   ├── api.ts                # Fetch client (Render URL / Vite /api proxy + X-API-Key)
│       │   └── formatters.ts         # PKR currency, +92 phone, date & status formatters
│       ├── components/
│       │   ├── ui/                   # Reusable primitives (Button, Card, Badge, Modal, Skeleton)
│       │   ├── layout/               # App shell (Sidebar, TopBar)
│       │   └── *Modal.tsx            # Operational workflows (Connection, Approval, Dispatch)
│       ├── pages/                    # Route views (Overview, DueQueue, Reminders, Customers, AgentChat)
│       ├── App.tsx                   # State coordinator & hash router
│       ├── index.css                 # Tailwind v4 entrypoint & @theme bindings
│       └── main.tsx                  # React DOM mount
└── CLAUDE.md                         # This design system & Figma MCP integration specification
```

### Feature Integration Rules for New Screens
1. Keep non-component TypeScript types (`src/types/api.ts`) and data utilities (`src/lib/*`) outside `.tsx` files so `react/only-export-components` stays warning-free.
2. Never call impure functions (`new Date()`) directly inside render bodies or call `setState` synchronously inside `useEffect`; key inner forms inside modals so React cleanly resets state on mount.
3. The only path that sends without a person approving is `app/services/auto_reminders.py`: a company setting, off by default, for loans due within 1-3 days. Never widen it to overdue, failed or rejected reminders.
4. Preserve all safety invariants in the UI: human confirmation (`reviewer_confirmed=true`) before approval, explicit retry flag (`allow_retry_failed=true`) for failed reminders, and `dry_run=true` default on WhatsApp dispatch.
