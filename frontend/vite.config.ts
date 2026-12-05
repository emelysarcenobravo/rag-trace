/// <reference types="vitest/config" />
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    // The backend's CORS policy allows http://localhost:5173, so keep this port fixed.
    port: 5173,
    strictPort: true,
  },
  test: {
    // jsdom simulates a browser DOM so React components can render in tests.
    environment: 'jsdom',
    setupFiles: './src/test/setup.ts',
    // Unit and integration tests only; e2e/ holds Playwright tests (npm run test:e2e).
    include: ['src/**/*.test.{ts,tsx}'],
    css: true,
  },
})
