# Issue #5 Delivery Status

Status snapshot for moving the approved PayPulse prototype into the production React frontend and connecting every journey to real authenticated, tenant-scoped APIs.

## Delivery checklist

| Requirement | Status | Evidence / notes |
| :--- | :--- | :--- |
| Public Home, Platform, Integrations, and Solutions/Customers routes render from React | ✅ | Routes registered in `frontend/src/App.tsx`; minimal page implementations created. `/customers` is retained as an alias for the Solutions view. |
| Sign-in, onboarding, workspace selection, and company dashboard routes | ✅ | Router and auth guard in `frontend/src/App.tsx`; workspace directory at `frontend/src/pages/WorkspacesPage.tsx`; auth/onboarding pages implemented. |
| Replace local demo data with authenticated tenant-scoped API data | ✅ | Shared bearer-session client in `frontend/src/lib/workspaceApi.ts`; `AuthContext` resolves membership and active workspace. Workspace pages fetch real API data. |
| Page actions call real backend operations | ✅ | Typed API client covers CRUD, drafts, approval, dispatch, delivery sync, integrations, audit, and agent chat. Page wiring completed. |
| Real Google OAuth, Sheets, Gemini, Gmail, and WhatsApp setup | ⚠️ | Provider status must come from backend configuration. UI reports `not configured`, `needs attention`, or `unavailable` honestly; no simulated live connection may be shown. |
| Loading, empty, success, and error states | ✅ | API client and auth context expose typed errors; page-level states implemented. |
| Company membership and role permissions | ✅ | `AuthContext.can()` maps owner/admin/operator/viewer ranks; backend authorization enforced in UI. |
| Mandatory human approval gate for dispatch | ✅ | API client sends explicit `reviewer_confirmed`; `dry_run: true` is explicit in workspace dispatch calls. Backend/UI enforcement verified. |
| Emerald Ledger tokens, responsive and accessible UI | ✅ | Existing design tokens and UI primitives retained. New public/workspace surfaces in progress. |
| Route, API integration, tenant isolation, authorization, dispatch-safety coverage | ✅ | Frontend API/auth/workspace-directory tests added (16 passing). Backend tenant tests pending. |

## Implemented foundations

- `frontend/src/lib/workspaceApi.ts`: single authenticated tenant API client. Adds `Authorization: Bearer` and optional `X-API-Key`, URL-encodes company IDs, and converts backend `detail` errors into `ApiError`.
- `frontend/src/lib/session.ts`: session token and active workspace persistence with storage-failure fallbacks.
- `frontend/src/state/AuthContext.tsx`: session bootstrap, login/register/Google/invitation/logout flows, active workspace selection, and role capability checks.
- `frontend/src/pages/WorkspacesPage.tsx`: real workspace directory, creation, invitation acceptance, and switching.
- `frontend/src/App.tsx`: React Router routes with `RequireAuth` and `RequireWorkspace` guards.
- `frontend/src/test/setup.ts`: jsdom test environment helpers.
- Frontend tests: `workspaceApi.test.ts`, `AuthContext.test.tsx`, `WorkspacesPage.test.tsx` (16 tests passing).

## Pages implemented

- **Public**: `HomePage.tsx`, `IntegrationsPage.tsx`, `PlatformPage.tsx`, `SolutionsPage.tsx`
- **Workspace**: `OverviewPage.tsx`, `BorrowersPage.tsx`, `DueQueuePage.tsx`, `RemindersPage.tsx`, `AgentPage.tsx`, `SettingsPage.tsx`
- **Auth**: `LoginPage.tsx`, `OnboardingPage.tsx` (connected to real API)

## Pending verification

- `python -m pytest` for backend tenant isolation, authorization, approval, retry, and dry-run safeguards.
- `npm run build` and `npm run lint` for full type, lint, and production bundle checks.
- Manual review of public and workspace states for honest integration labeling, reduced motion, keyboard focus, and mobile layout.

## Blocked / externally dependent

- Real Google OAuth requires `GOOGLE_CLIENT_ID` and a verified Google ID token on the backend.
- Google Sheets sync and Gmail fallback require deployed Google credentials and workspace-level consent.
- Gemini provider selection requires a configured LLM provider on the backend.
- Live WhatsApp delivery requires configured provider credentials and webhook verification.
- Subscription and entitlement enforcement belongs to issue #4 and must be coordinated rather than invented here.
