# PayPulse Mobile (`flutter_app`)

Standalone Flutter mobile & web client for the **PayPulse AI WhatsApp Payment Reminder Agent** ([backend](../app/main.py) on Render: `https://ai-payment-reminder-agent.onrender.com`).

## Documentation & Design Memory (`docs/` & `design/`)
- [AGENTS.md](AGENTS.md) — Engineering guardrails & design-approval workflow rules
- [docs/mvp.md](docs/mvp.md) — Problem statement, 4 MVP features, screen list (`S01`–`S13`), and demo flow
- [docs/product.md](docs/product.md) — Full vision, personas, roles, flows, and risk mitigations
- [docs/tech-stack.md](docs/tech-stack.md) — Feature-based Clean Architecture (`provider`, `http`, `flutter_secure_storage`, `google_fonts`, `intl`)
- [docs/design.md](docs/design.md) — Emerald Ledger palette (`#059669`, `#F7F8FA`, `#0F172A`), **Poppins** + **JetBrains Mono** scale, and screen inventory
- [docs/plan.md](docs/plan.md) — Phased design, development, testing, and review roadmap
- [design/index.html](design/index.html) — Approved interactive mobile HTML prototype (`390×844`)

## Quick Start

```bash
cd flutter_app
flutter pub get
flutter analyze
flutter test
flutter run -d chrome
```

### Android Emulator / Physical Device Notes
- Open **Connection Settings** inside the app (top-right gear icon) to enter your optional `X-API-Key` (`APP_API_KEY`) securely on device.
- Use `https://ai-payment-reminder-agent.onrender.com` for live Render production, or `http://10.0.2.2:8000` when testing against a local FastAPI Uvicorn server from an Android emulator.
