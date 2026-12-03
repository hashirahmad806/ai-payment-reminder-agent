# PayPulse Flutter App — Delivery Plan (`plan.md`)

**Estimated Timeline:** 3–4 weeks (part-time/solo or accelerated AI-assisted execution)  
**Target Directory:** `flutter_app/`  
**Strict Rule:** Zero Flutter implementation code is written until Phase 1 HTML design is approved.

---

## Phase 1: Design (Approve an HTML Design First)

- **Deliverable:** Interactive mobile-sized (`390×844`) HTML prototype in `flutter_app/design/index.html` implementing every screen and state (`S01`–`S13`) from `docs/design.md` with Emerald Ledger colors and **Poppins** typography.
- **What "Done" Means:**
  - User opens `flutter_app/design/index.html` in a browser, clicks through all 13 screens/sheets/states cleanly at mobile viewport size, requests any visual/UX tweaks, and gives **explicit approval** to start coding.

---

## Phase 2: Development (Split Into 3–6 Screen Sub-Phases)

### Sub-Phase 2A: Frontend UI Batch 1 — Boot, Auth & Overview (4 Screens)
*Static / fake repository data first so layout & navigation are locked early.*
- **Screens:**
  1. `S01` Splash & Health Boot
  2. `S02` Connection & `X-API-Key` Sheet
  3. `S03` Overview Dashboard (+ `S04` Empty State)
  4. `S05` Due Queue
- **What "Done" Means:**
  - `flutter create flutter_app` clean project created with **Poppins** theme tokens and shared widgets (`PayPulseCard`, `StatusBadge`, `PrimaryButton`, `NavigationBar` shell).
  - All 4 screens render cleanly on `360px` and `390px` viewports with mock data, interactive filter chips, and passing widget tests + zero `flutter analyze` warnings.

### Sub-Phase 2B: Frontend UI Batch 2 — Reminders, Approval, Dispatch & Customers (5 Screens)
- **Screens:**
  1. `S06` Reminders Queue (+ `S09` Failed Recovery banner/card state)
  2. `S07` Human Approval Bottom Sheet (`reviewer_confirmed` checkbox gate)
  3. `S08` WhatsApp Dispatch Bottom Sheet (`Dry-Run` default, `Reminder Text` vs `Meta Template` toggle, `Use hello_world`, results box)
  4. `S10` Customers Search Screen
  5. `S11` Customer Ledger Bottom Sheet
- **What "Done" Means:**
  - Approving is visually blocked until `reviewer_confirmed` is checked; Dispatch always opens in `Dry-Run Preview`.
  - Search filtering and ledger sheets animate smoothly with passing widget tests for approval guards, retry state, and empty search results.

### Sub-Phase 2C: Frontend UI Batch 3 — AI Agent Chat & Error States (3 Screens/States)
- **Screens:**
  1. `S12` AI Payment Assistant (chat feed, starter prompt chips, collapsible live `StepTimeline` card, horizontally scrollable Markdown data tables)
  2. `S13` Backend Waking / `401` / Offline Error Recovery State + Skeleton Loaders
  3. Notification Toast & Copy Helpers (`wamid`, invoice ID)
- **What "Done" Means:**
  - Wide Markdown tables inside `S12` scroll horizontally inside chat cards with zero RenderFlex overflow.
  - Skeleton, waking (`45s` cold-start), and `401`/network error views pass widget tests.

### Sub-Phase 2D: Backend Confirmation & Optional Webhook Enhancement
- **Scope:**
  - Verify all 12 FastAPI endpoints (`app/main.py`) with mobile client requirements (`CORS`, `X-API-Key`, SSE headers, `45s` timeouts).
  - If confirmed by user in `tech-stack.md`: add `whatsapp_message_id`, `delivery_status`, and `failure_reason` to `Reminder` (`app/database/models.py`) plus `GET`/`POST /webhooks/whatsapp` in `app/main.py` to capture async Meta delivery/error statuses (`131047`, `131030`, `delivered`, `read`).
- **What "Done" Means:**
  - `pytest -v` passes 100% on backend, and live `/health` + `/agent/chat/stream` + `/reminders/send` dry-run contract verified.

### Sub-Phase 2E: Full End-to-End Integration (Wire Flutter to FastAPI)
- **Scope:**
  - Implement Feature-Based Clean Architecture `data/` + `domain/` layers (`Dio` HTTP client, `X-API-Key` interceptor, `flutter_secure_storage`, chunked SSE parser for `/agent/chat/stream`, fallback to `/agent/chat`, and Riverpod provider invalidation across screens).
- **What "Done" Means:**
  - Zero mock data remains in production providers; every action (health check, draft creation, human approval, retry re-approval, dry-run/template send, customer search, and streaming AI chat) runs live against FastAPI (`Render` or local Uvicorn).

---

## Phase 3: Testing

- **Automated Verification:**
  - `flutter analyze` → `0` errors / `0` warnings.
  - `flutter test --coverage` → full pass across:
    - Unit tests (formatters, JSON DTOs, SSE packet fragmentation, confirmation/dry-run domain guards)
    - Repository/Controller tests (mocked `Dio` covering `401`, `429`, `502`, SSE fallback)
    - Widget tests (all 13 screens/sheets at narrow phone width)
- **Manual End-to-End QA (Mobile Device / Emulator against Render):**
  - Test Render cold-start loader (`S13`), `401` API-key recovery (`S02`), duplicate-safe drafting (`S05`), mandatory confirmation (`S07`), dry-run + `hello_world` live dispatch (`S08`), and live `"any detail about Awais"` streaming table (`S12`).
- **What "Done" Means:**
  - All automated suites green + complete 3-minute MVP demo runs smoothly without errors or layout overflow.

---

## Phase 4: Documentation & Review

- **Scope:**
  - Write `flutter_app/README.md` with exact setup (`flutter pub get`, `flutter test`, `flutter run`), environment notes, and build commands (`flutter build apk --release`).
  - Run `/code-review` across `flutter_app/` verifying Clean Architecture boundaries, no hardcoded secrets, zero emojis, and full alignment with `design.md` and `mvp.md`.
  - Run `git status` check confirming no keystores, `.env`, or build artifacts leak into commits.
- **What "Done" Means:**
  - Code review passes cleanly, all 5 docs match implemented behavior 1:1, and the app is ready for release/demo.
