# PayPulse Agentic Redesign Implementation Plan

> Executed natively in one session (superpowers:executing-plans). No commits unless the owner asks.

**Goal:** A working, safe, faster and better-animated PayPulse.

**Architecture:** Mount the existing workspace router in `create_app`; rebuild workspace pages as typed components on `workspaceApi`; rebuild Home around one `AgentLoopDemo`; lazy-load routes.

**Tech Stack:** FastAPI, SQLAlchemy, React 19, TypeScript, Tailwind v4, Vitest, pytest.

**Spec:** `docs/superpowers/specs/2026-12-24-paypulse-agentic-redesign-design.md`

## Global Constraints
- `reviewer_confirmed=true` before approval; `allow_retry_failed=true` for failed; `dry_run=true` default.
- Tokens via `var(--color-*)`; amounts, IDs and phones use `font-mono tabular-nums`; Phosphor icons only.
- No `@ts-nocheck`; hooks before early returns; no new dependencies.

## Review Focus
- Second borrower without an email is accepted (Task 1).
- Page refresh keeps the session (Task 1).
- Send clicked by accident performs a dry run (Task 2).
- User of company A requests company B: refused (Task 1).
- Reminder without message text cannot be approved (Task 2).

## Tasks
- [x] **1. Foundations.** `app/main.py` includes `build_workspace_router`; `get_db(request)` reads `app.state.session_factory`; `create_customer` compares email only when given; `refresh()` keeps the stored token; HomePage is UTF-8. Tests: `tests/test_workspace_api.py`, `AuthContext.test.tsx`.
- [x] **2. Reminders.** `RemindersPage` with preview, approval, `DispatchDialog` (test run / live). Test: `RemindersPage.test.tsx`.
- [x] **3. Agent.** Chat endpoint accepts `history`, returns `{reply, context, references}`; conversation UI. Tests: both sides.
- [x] **4. Overview, Borrowers, Due queue, Settings.** Test: `BorrowersPage.test.tsx` submits typed values.
- [x] **5. Home.** `AgentLoopDemo` + 7 sections; links resolve. Test: `HomePage.test.tsx`.
- [x] **6. Speed and motion.** `lazy()` routes; one scroll loop; reduced motion honoured. Check: `npm run build` sizes against 658 kB baseline.
- [x] **7. Verify.** pytest, vitest, `tsc -b`, oxlint, build, browser at 1440 and 375 px.
