# Match the HTML Design Implementation Plan

**Goal:** Make the React app look and move like `design/index.html`, with its known faults fixed.

**Architecture:** The design's stylesheet is ported to `frontend/src/styles/design.css` with its class names kept, so markup can be compared line by line. Inline styles become named classes in `site.css` (public, auth) and `workspace.css`. Shared UI components (`Button`, `Card`, `StatusBadge`, `PageHeader`) take on the design's look so every workspace page follows.

**Tech Stack:** React 19, TypeScript, Tailwind v4, Phosphor icons, Vitest. No new dependencies.

**Spec:** `design/` (read-only), approved in chat on 2026-12-24.

## Global Constraints

- Sign-in, approvals, test runs, sends and surveys keep working unchanged: `reviewer_confirmed=true`, `allow_retry_failed=true`, `dry_run=true` by default.
- No made-up customers, quotes or results. Samples are labelled as samples.
- Google Sheets sync, Gmail and Gemini are labelled "Planned".
- Workspace shows stored data only: no mark-up or instalment numbers.
- Colours through `var(--color-*)`; amounts, IDs, phones and counts in the mono font; Phosphor icons only.
- No page is wider than a 375px phone. All motion stops with `prefers-reduced-motion`.

## Tasks

- [ ] 1. Shared look: `design.css`, `site.css`, tokens, fonts, `BrandMark`, `Reveal`, pointer effects, page curtain, `PublicLayout` (bar, menu, footer).
  Test: menu opens, traps focus, closes on Escape and returns focus.
- [ ] 2. Home page: all design sections in order.
  Tests: scenario tabs, approve step, loan filter, FAQ, every in-page link has a target.
- [ ] 3. Product, Integrations, Customers. Test: cadence preview changes with the chosen profile.
- [ ] 4. Sign-in and sign-up in the public shell. Existing auth tests keep passing.
- [ ] 5. Workspace shell and seven pages. Existing page tests keep passing.
- [ ] 6. Purge unused CSS, run every check, compare with the design at 1440px and 375px.

## Review Focus

- Long company or borrower names must truncate or wrap, not widen the page.
- Failed count request: the sidebar still works, without badges.
- Jumping to `#plans` from another page lands on a visible section.
- Fast scrolling or an in-page jump must not leave a section invisible.
- A viewer (read-only role) sees no action they cannot use.
