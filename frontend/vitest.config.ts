import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  test: {
    environment: 'jsdom',
    // The design rules test reads the real stylesheets.
    css: { include: /\?raw/ },
    // Bundle the icon barrel once; loading its ~4,500 modules per file dominated run time.
    deps: { optimizer: { client: { enabled: true, include: ['@phosphor-icons/react'] } } },
    setupFiles: ['./src/test/setup.ts'],
    restoreMocks: true,
    clearMocks: true,
    include: ['src/**/*.test.{ts,tsx}'],
  },
})
