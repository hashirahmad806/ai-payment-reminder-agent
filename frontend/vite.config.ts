import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

const devProxyTarget =
  process.env.VITE_DEV_PROXY_TARGET || 'https://ai-payment-reminder-agent.onrender.com'

// Link previews need full addresses. Vercel gives the live site's name while it builds.
const site = process.env.VERCEL_PROJECT_PRODUCTION_URL
const siteAddress = {
  name: 'site-address',
  transformIndexHtml: (html: string) => html.replaceAll('%SITE%', site ? `https://${site}` : ''),
}

export default defineConfig({
  plugins: [react(), tailwindcss(), siteAddress],
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: devProxyTarget,
        changeOrigin: true,
        secure: true,
        rewrite: (path) => path.replace(/^\/api/, ''),
      },
    },
  },
})
