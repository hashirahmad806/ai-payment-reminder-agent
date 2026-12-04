# PayPulse UI — React Operations Console

React 19 + TypeScript + Tailwind CSS v4 frontend for the [AI WhatsApp Payment Reminder Agent](https://ai-payment-reminder-agent.onrender.com/) FastAPI backend.

## Local Development

```powershell
cd frontend
npm install
npm run dev
```

During local development, `vite.config.ts` proxies `/api/*` directly to `https://ai-payment-reminder-agent.onrender.com` so the console works immediately without CORS issues.

- The console opens on a **sign-in screen**. Paste your `APP_API_KEY` (`X-API-Key` header), optionally expand **Connection details** to switch between `/api` (dev proxy) and your direct Render URL, then verify. The key is stored in `sessionStorage` only; **Sign out** in the top bar clears it.
- Deployments whose root payload reports `api_key_protected=false` skip the gate and can enter without a key.
- After signing in, **API Connection** in the top bar (or the health pill in the sidebar) still allows changing the URL or key.

## Production Build & Static Hosting (Render / Vercel)

```powershell
cd frontend
npm run lint
npm run build
```

Deploy `frontend/` as a Render Static Site:
- **Root Directory:** `frontend`
- **Build Command:** `npm install && npm run build`
- **Publish Directory:** `dist`
- **Environment Variable:** `VITE_API_BASE_URL=https://ai-payment-reminder-agent.onrender.com`
