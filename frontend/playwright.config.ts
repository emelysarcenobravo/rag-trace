import { defineConfig, devices } from '@playwright/test'

/**
 * End-to-end tests: a real browser, the real backend, and a throwaway database.
 * Start them with `npm run test:e2e` (e2e/run-e2e.sh), which creates the
 * database container and sets E2E_DATABASE_URL.
 */

const databaseUrl = process.env.E2E_DATABASE_URL ?? ''

// Safety check: refuse to run against anything but the throwaway container,
// so the tests can never write to a real database.
if (!databaseUrl.startsWith('postgresql://postgres:ragtrace-e2e@127.0.0.1:54330/')) {
  throw new Error(
    'E2E_DATABASE_URL is missing or not the test database. Run the tests with `npm run test:e2e`.',
  )
}

/**
 * The current environment plus `overrides`. Any inherited Anthropic or Claude
 * setting (keys, tokens, URLs) is dropped first, so the servers only see the
 * test values below and no real credential can reach them.
 */
function environment(overrides: Record<string, string>): Record<string, string> {
  const inherited = Object.entries(process.env).filter(
    (entry): entry is [string, string] =>
      entry[1] !== undefined && !/^(ANTHROPIC|CLAUDE)/i.test(entry[0]),
  )
  return { ...Object.fromEntries(inherited), ...overrides }
}

const FAKE_ANTHROPIC_PORT = 8788
const FAKE_SUPABASE_AUTH_PORT = 8789
const BACKEND_PORT = 8001 // Not 8000, so it can run alongside your own backend.
// The backend's CORS policy only allows http://localhost:5173.
const FRONTEND_URL = 'http://localhost:5173'

export default defineConfig({
  testDir: './e2e',
  // One shared database and backend: run tests one at a time, in order.
  workers: 1,
  fullyParallel: false,
  // Processing a PDF loads the embedding model the first time, which is slow.
  timeout: 90_000,
  expect: { timeout: 15_000 },
  retries: 0,
  // In CI, fail if a test was left as test.only, and show failures inline on GitHub.
  forbidOnly: Boolean(process.env.CI),
  reporter: process.env.CI ? [['github'], ['list']] : [['list']],
  use: {
    baseURL: FRONTEND_URL,
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: [
    {
      // Stands in for Anthropic's API; see e2e/support/fake_anthropic.py.
      command: `python3 e2e/support/fake_anthropic.py ${FAKE_ANTHROPIC_PORT}`,
      url: `http://127.0.0.1:${FAKE_ANTHROPIC_PORT}/health`,
      reuseExistingServer: false,
    },
    {
      // Stands in for Supabase Auth; see e2e/support/fake_supabase_auth.py.
      // Runs with the backend's Python, which has PyJWT[crypto] for signing tokens.
      command: `../backend/venv/bin/python e2e/support/fake_supabase_auth.py ${FAKE_SUPABASE_AUTH_PORT}`,
      url: `http://127.0.0.1:${FAKE_SUPABASE_AUTH_PORT}/health`,
      reuseExistingServer: false,
    },
    {
      // The real FastAPI backend. Variables set here win over backend/.env
      // (python-dotenv doesn't override existing ones), so the real database
      // URL and the real API key are never used.
      command: `venv/bin/uvicorn app.main:app --host 127.0.0.1 --port ${BACKEND_PORT}`,
      cwd: '../backend',
      url: `http://127.0.0.1:${BACKEND_PORT}/health/db`,
      reuseExistingServer: false,
      timeout: 120_000,
      env: environment({
        DATABASE_URL: databaseUrl,
        ANTHROPIC_API_KEY: 'e2e-dummy-key',
        ANTHROPIC_MODEL: 'claude-e2e-fake',
        ANTHROPIC_BASE_URL: `http://127.0.0.1:${FAKE_ANTHROPIC_PORT}`,
        // Verify sign-in tokens with the fake Supabase Auth's public key, and
        // keep accounts' PDFs in its in-memory Storage.
        SUPABASE_URL: `http://127.0.0.1:${FAKE_SUPABASE_AUTH_PORT}`,
        SUPABASE_PUBLISHABLE_KEY: 'e2e-publishable-key',
        // Use the real Claude code path (against the fake API), not fake answers.
        RAGTRACE_FAKE_ANSWERS: 'false',
      }),
    },
    {
      command: 'npm run dev',
      url: FRONTEND_URL,
      reuseExistingServer: false,
      // These win over frontend/.env.local, so your real Supabase project is never used.
      env: environment({
        VITE_API_BASE_URL: `http://localhost:${BACKEND_PORT}`,
        VITE_SUPABASE_URL: `http://127.0.0.1:${FAKE_SUPABASE_AUTH_PORT}`,
        VITE_SUPABASE_PUBLISHABLE_KEY: 'e2e-publishable-key',
      }),
    },
  ],
})
