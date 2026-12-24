# PayPulse agentic redesign: design

**Status:** approved in conversation, 2026-12-24.

## Intent
Make PayPulse feel like a professional agent service for lending teams: working end to end, faster, and animated where motion explains something.

## Goals
- Sign-up, sign-in, page refresh and every workspace page work.
- Nothing is sent live without a deliberate, clearly labelled action, and the reviewer always sees the exact message.
- Home page of about 7 sections whose hero plays the agent loop and pauses for human approval.
- Each area's code loads only when opened.

## Non-goals
New providers, billing, brand changes. Emerald palette and fonts stay. Late-payment surveys were added afterwards: see `2026-12-24-late-payment-surveys-design.md`.

## Anti-goals
Invented testimonials or performance figures; motion that delays work; showing agent steps that did not happen.

## Behaviour
- **Home:** hero with looping agent demo, problem, how it works (one loop), workspace preview, integrations, ways to run it (`#plans`), questions and closing call to action. The demo is labelled as sample data.
- **Overview:** opens with "What needs you today", then figures, schedule and approvals.
- **Borrowers:** list, search, add borrower, add payment, mark paid.
- **Due queue:** overdue / today / upcoming, and "Create drafts".
- **Reminders:** list beside a WhatsApp-style preview of the full message. Approval needs a confirmation tick. "Test run" is the default; live sending is a separate dialog needing its own tick.
- **Agent:** conversation with suggested questions, the records actually read, and cards linking to borrowers and drafts. The agent answers only; it cannot approve or send.
- **Settings:** workspace, members, invitations (with the token shown once), integration status.
- **Motion:** 150-400 ms, transform/opacity only, off under reduced motion.

## Approaches
1. **Repair, then rebuild page by page on the existing tokens (chosen).** Keeps what works; each step is testable.
2. Restyle only: faster, but leaves sign-in broken and live sending unsafe.
3. New component library: consistent, but a rewrite for little visible gain.

## Left to the builder
Component boundaries, exact timings, copy within these rules.
