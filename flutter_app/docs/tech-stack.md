# PayPulse Flutter App — Technical Architecture & Stack (`tech-stack.md`)

**Target Directory:** `flutter_app/`  
**Requirement Note:** Every technology choice includes a concise one-line rationale.

---

## 1. Language & Framework

- **Language:** Dart `3.14.0` *(verified installed)*  
  *Why:* Sound null safety, strong async/stream primitives for SSE, and single codebase compilation to native ARM64 on Android and iOS.
- **Framework:** Flutter `3.50.1` (`stable`, Material 3) *(verified installed)*  
  *Why:* Delivers pixel-consistent 60fps mobile UI from our HTML design tokens across Android and iOS without maintaining two native codebases.

---

## 2. Architecture & Folder Structure (Feature-Based Clean Architecture)

Every feature encapsulates its own **`data`** (DTOs, remote datasources, repository impls), **`domain`** (pure entities, repository interfaces, use cases), and **`presentation`** (Riverpod controllers, screens, bottom sheets, widgets), keeping business rules independent of Flutter widgets and HTTP libraries.

*Why:* Feature-based Clean Architecture isolates backend JSON changes inside `data`, keeps approval/safety logic unit-testable in `domain`, and stops cross-screen coupling as screens grow.

```text
flutter_app/
├── AGENTS.md
├── docs/
│   ├── mvp.md
│   ├── product.md
│   ├── tech-stack.md
│   ├── design.md
│   └── plan.md
├── design/
│   └── index.html                     # Approved interactive mobile HTML design (Step 3)
├── pubspec.yaml
├── lib/
│   ├── main.dart                      # App bootstrap wrapped in Riverpod ProviderScope
│   ├── app.dart                       # MaterialApp.router, Poppins ThemeData, adaptive navigation shell
│   ├── core/
│   │   ├── config/                    # Env defaults, Render URL preset, API timeouts (45s connect)
│   │   ├── errors/                    # Typed AppFailure hierarchy (AuthFailure, RateLimitFailure, NetworkFailure)
│   │   ├── network/                   # Dio factory, X-API-Key interceptor, raw SSE line/frame parser
│   │   ├── storage/                   # SecureStorageService wrapper around flutter_secure_storage
│   │   ├── theme/                     # Emerald Ledger ColorScheme, Poppins TextTheme, 8dp spacing/radius tokens
│   │   └── utils/                     # PKR currency formatter, +92 phone formatter, overdue date helpers
│   ├── shared/
│   │   └── widgets/                   # PrimaryButton, PayPulseCard, StatusBadge, KpiCard, EmptyView, ErrorView, SheetHandle
│   └── features/
│       ├── connection/
│       │   ├── data/                  # health_remote_datasource.dart, connection_repository_impl.dart
│       │   ├── domain/                # health_status.dart, connection_settings.dart, test_connection_usecase.dart
│       │   └── presentation/          # connection_controller.dart, splash_screen.dart, connection_sheet.dart
│       ├── overview/
│       │   ├── data/                  # summary_report_dto.dart, overview_repository_impl.dart
│       │   ├── domain/                # summary_report.dart, get_summary_usecase.dart
│       │   └── presentation/          # overview_controller.dart, overview_screen.dart
│       ├── due_queue/
│       │   ├── data/                  # due_payment_dto.dart, due_queue_repository_impl.dart
│       │   ├── domain/                # due_payment.dart, draft_result.dart, classify_due_usecase.dart
│       │   └── presentation/          # due_queue_controller.dart, due_queue_screen.dart
│       ├── reminders/
│       │   ├── data/                  # reminder_dto.dart, dispatch_dto.dart, reminders_repository_impl.dart
│       │   ├── domain/                # reminder.dart, dispatch_summary.dart, approve_reminder_usecase.dart, send_reminders_usecase.dart
│       │   └── presentation/          # reminders_controller.dart, reminders_screen.dart, approval_sheet.dart, dispatch_sheet.dart
│       ├── customers/
│       │   ├── data/                  # customer_dto.dart, payment_dto.dart, customers_repository_impl.dart
│       │   ├── domain/                # customer.dart, payment.dart, search_customers_usecase.dart
│       │   └── presentation/          # customers_controller.dart, customers_screen.dart, customer_ledger_sheet.dart
│       └── agent_chat/
│           ├── data/                  # sse_event_dto.dart, agent_remote_datasource.dart, agent_repository_impl.dart
│           ├── domain/                # chat_message.dart, stream_event.dart, send_agent_turn_usecase.dart
│           └── presentation/          # agent_controller.dart, agent_chat_screen.dart, step_timeline.dart, markdown_table_view.dart
└── test/
    ├── unit/                          # Formatters, DTO parsing, SSE frame splitter, domain approval/dry-run guards
    ├── features/                      # Repository & Riverpod controller tests using mocked Dio / Fake repositories
    └── widgets/                       # Pump tests for every screen, bottom sheet, error state, and table overflow
```

---

## 3. State Management & Navigation

- **State Management:** **`provider`** (`ChangeNotifierProvider` + `MultiProvider`)  
  *Why:* Already resolved locally with zero code-gen, clean constructor-injected `ChangeNotifier` ViewModels, and deterministic overrides in widget tests.
- **Navigation:** **`IndexedStack` + Adaptive `NavigationBar` / `NavigationRail` + Modal Bottom Sheets**  
  *Why:* Keeps scroll position and active AI Agent SSE stream alive across all 5 main tabs while avoiding deep nested route boilerplate.

---

## 4. Networking & SSE Streaming

- **HTTP & Stream Client:** **`http`** (`package:http/http.dart`, `Client.send()` returning `StreamedResponse` for `/agent/chat/stream`)  
  *Why:* Official Dart package providing chunked byte streams for SSE parsing, `X-API-Key` header injection, `45s` cold-start timeouts, and `package:http/testing.dart` `MockClient` for offline tests.
- **Auth & Secret Storage:** **`flutter_secure_storage`** (plus **`shared_preferences`** strictly for non-secret settings)  
  *Why:* Encrypts `APP_API_KEY` inside iOS Keychain and Android Keystore while keeping non-sensitive preferences (last URL preset, upcoming-days preference) fast to read.

---

## 5. Backend Decision (**Question for You Before Locking Phase 2D**)

**Recommended Choice:** Reuse our **existing FastAPI backend on Render** (`https://ai-payment-reminder-agent.onrender.com`, source in `../app/main.py`) instead of building a separate Supabase/Firebase backend.  
*Why:* It already runs PostgreSQL/SQLite persistence, Excel seeding, LangChain/Groq `openai/gpt-oss-120b` tools, SSE streaming (`/agent/chat/stream`), human-approval gating, and Meta WhatsApp Cloud API integration—eliminating duplicate backend logic and keeping Web + Mobile data in sync.

**Before we reach backend integration (Phase 2D), please confirm two backend choices:**
1. Confirm keeping the **existing Render FastAPI service** as the sole backend for Flutter.
2. Confirm whether **WhatsApp delivery webhook tracking** (`GET`/`POST /webhooks/whatsapp` + saving `whatsapp_message_id` / `delivery_status` on `Reminder`) should be added to FastAPI as part of this mobile build or kept as a separate backend task.

---

## 6. Main Packages (`pubspec.yaml`)

| Package | Role | One-Line Reason |
| :--- | :--- | :--- |
| `provider` | State management & DI | Official Flutter Favorites package enabling `ChangeNotifier` ViewModels and clean test injection. |
| `http` | REST & SSE HTTP client | Official Dart HTTP package supporting `StreamedResponse` SSE parsing and built-in `MockClient` testing. |
| `flutter_secure_storage` | Secret credential storage | Protects `APP_API_KEY` using hardware-backed OS Keychain / Android Keystore. |
| `shared_preferences` | Non-secret settings | Stores lightweight UI defaults (`baseUrl` preset) synchronously without storing secrets. |
| `google_fonts` | Typography | Loads **Poppins** and **JetBrains Mono** consistently across Android, iOS, and Web. |
| `intl` | Currency & date formatting | Formats `PKR` amounts (`#,##0.00`) and ISO dates cleanly across device locales. |
| `flutter_lints` *(dev)* | Static analysis | Enforces recommended Dart/Flutter lint rules on every build. |

---

## 7. Testing Approach

- **Unit Tests (`test/unit/`):** Verify JSON mapping, `PKR`/phone formatting, chunked SSE parsing across split network packets, and safety invariants (`reviewer_confirmed`, `dry_run: true`).  
  *Why:* Catches protocol regressions and stream bugs in milliseconds with zero network calls.
- **Controller & Repository Tests (`test/features/`):** Mock `Dio` adapters to assert `401` handling, `429`/`502` Groq recovery, `/agent/chat/stream` -> `/agent/chat` fallback, and cross-provider state invalidation.  
  *Why:* Verifies business workflows and error paths deterministically before touching physical devices.
- **Widget Tests (`test/widgets/`):** Render screens at `360x800` narrow phone width, verify confirmation checkboxes gate live API calls, and confirm Markdown tables scroll horizontally without overflow errors.  
  *Why:* Prevents layout overflows, disabled-button regressions, and missing states in real UI trees.
- **Static Checks:** Enforce `flutter analyze` (`0` issues) + `flutter test` (`100%` pass) on every sub-phase.  
  *Why:* Guarantees clean, maintainable Dart code ready for CI and store builds.
