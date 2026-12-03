# AGENTS.md — PayPulse Flutter Mobile App (`flutter_app/`)

> Read this file and all five Markdown files in `flutter_app/docs/` (`mvp.md`, `product.md`, `tech-stack.md`, `design.md`, `plan.md`) at the start of every new session before writing code.

---

## Project Snapshot
- **Directory:** `flutter_app/` (standalone Flutter client inside `ai-payment-reminder-agent`)
- **Backend API:** Existing FastAPI service (`https://ai-payment-reminder-agent.onrender.com`) — see `../app/main.py`
- **Web Console Reference:** `../frontend/` (`https://paypulse-omega.vercel.app/`)
- **Installed SDK:** Flutter `3.50.1` (`stable`), Dart `3.14.0`

---

## Non-Negotiable Engineering & Safety Rules

1. **Design Approval Gate (`Phase 1`):**
   - **No Flutter app code (`lib/` / `pubspec.yaml`) until `flutter_app/design/index.html` is reviewed and explicitly approved by the user.**
2. **Human-Approval Safety Gate (Payment Reminders):**
   - Never auto-approve reminders or bypass `reviewer_confirmed: true`.
   - Always default WhatsApp dispatch (`POST /reminders/send`) to `dry_run: true`.
   - Distinguish Meta HTTP `200` acceptance (`wamid`) from confirmed customer delivery when using free-form text outside a 24-hour customer window.
3. **Architecture Guardrails (Feature-Based Clean Architecture):**
   - Keep `core/` (network, storage, theme, formatters), `shared/` (reusable design widgets), and feature modules (`features/<name>/{data,domain,presentation}`) cleanly separated.
   - No direct `http` calls inside widgets; UI reads `ChangeNotifier` controllers via `provider` only.
4. **Visual & Design Lock (`docs/design.md`):**
   - Use **Emerald Ledger** hex tokens (`#059669` primary, `#F7F8FA` canvas, `#FFFFFF` surface, `#0F172A` ink) — never default Material purple or purple gradients.
   - Use **Poppins** for UI text and **JetBrains Mono** (`tabularFigures`) for `PKR` amounts, invoice IDs, phone numbers, and WhatsApp `wamid` strings.
   - Never use emojis in UI labels, buttons, or code — use Phosphor icons only.
5. **Security & Secrets:**
   - Store `X-API-Key` solely via `flutter_secure_storage` — never commit keys, tokens, or `.env` secrets.
6. **Verification Gate Before Saying "Done":**
   - `flutter analyze` → `0` warnings / `0` errors.
   - `flutter test` → `100%` pass rate across unit, repository, and widget tests.
