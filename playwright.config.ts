import { defineConfig, devices } from '@playwright/test'

/**
 * End-to-end tests: they run the real app against the local Supabase stack.
 * Prerequisites: `make db-start` (Docker) and the .env file (`make env`).
 *
 * By default they run on a production build (port 3200): faster and closer
 * to the deployed app. With E2E_DEV=1 they use the dev server (port 3100).
 */
const useDev = process.env.E2E_DEV === '1'
const PORT = Number(process.env.E2E_PORT ?? (useDev ? 3100 : 3200))
/** Every page.goto("/…") is relative to this. */
const baseURL = `http://localhost:${PORT}`

export default defineConfig({
  testDir: 'test/e2e',
  // Tests one by one across the workers, not whole files: each test signs up its own account,
  // whose data no other test can reach (RLS), so any two can run at once. Whole files left the
  // run waiting on the longest (the responsive specs, a third of the time, each on one worker).
  // The only shared account, auth.spec's demo, keeps that file's tests in order (its own
  // `mode: 'default'`). Four on CI's 4-core runner for a public repository, two on a laptop,
  // where the editor and Docker take their share.
  fullyParallel: true,
  workers: process.env.CI ? 4 : 2,
  retries: process.env.CI ? 1 : 0,
  // A local database missing a migration stops the run first (migrations.ts). The accounts the
  // tests sign up are deleted, with their tracks and files, before and after a run; during it they
  // are owners (test-owners.ts, whose setup returns its own teardown).
  globalSetup: ['./test/e2e/migrations.ts', './test/e2e/test-accounts.ts', './test/e2e/test-owners.ts'],
  globalTeardown: './test/e2e/test-accounts.ts',
  timeout: 60_000,
  expect: { timeout: 15_000 },
  // On CI each test on a line of the log with its duration (`list`), where the slow ones show;
  // `github` adds the failures as annotations on the run, `html` the report kept on a failure.
  reporter: process.env.CI ? [['list'], ['github'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL,
    locale: 'en-US',
    // Debugging aids, kept only for failed tests (in test-results/ and playwright-report/).
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    // The production build registers the PWA's service worker, which takes over the page whenever
    // its precache ends: requests it then handles never reach page.route(), so an upload a test
    // holds back goes straight through on a slow runner. No test is about the service worker.
    serviceWorkers: 'block',
  },
  projects: [
    // Every flow, on the desktop layout; the touch-screen checks have their own projects below.
    { name: 'chromium', use: { ...devices['Desktop Chrome'] }, testIgnore: /responsive\.spec\.ts/ },
    // Touch screens: only the responsive spec, written for phone and tablet layouts. Both run in
    // Chromium (no extra browser to install), with touch and a mobile viewport emulated.
    { name: 'phone', use: { ...devices['Pixel 7'] }, testMatch: /responsive\.spec\.ts/ },
    {
      name: 'tablet',
      // An 820×1180 portrait tablet (iPad Air size): between the `md` and `lg` breakpoints.
      use: { ...devices['Desktop Chrome'], viewport: { width: 820, height: 1180 }, hasTouch: true, isMobile: true },
      testMatch: /responsive\.spec\.ts/,
    },
  ],
  webServer: {
    // The production server reads its runtime config (audio storage keys…) from the environment.
    command: useDev ? `pnpm exec nuxt dev --port ${PORT}` : 'pnpm build && node --env-file=.env .output/server/index.mjs',
    // Storage clean-up without the 24-hour safety delay, so the e2e test can delete the orphans it creates.
    env: { PORT: String(PORT), NUXT_STORAGE_CLEANUP_MIN_AGE_HOURS: '0' },
    url: `${baseURL}/api/health`,
    // Locally, a server already running on the port is reused (note: it may be an old build).
    reuseExistingServer: !process.env.CI,
    timeout: 300_000,
  },
})
