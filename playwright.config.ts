import { defineConfig, devices } from '@playwright/test'

// E2E_PREVIEW=1 tests the production build (`npm run perf`); otherwise the dev server.
const preview = !!process.env.E2E_PREVIEW
// Ports overridable so a second worktree never silently reuses another one's server.
const port = preview ? (process.env.FFT_PREVIEW_PORT ?? '4173') : (process.env.FFT_DEV_PORT ?? '5173')
const baseURL = `http://localhost:${port}`

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  // Each worker runs Chromium + SwiftShader WebGL; past ~6 the CPU saturates and slow
  // 001/002 drag tests time out (003 integrator measurement). Cap rather than raise timeouts.
  workers: process.env.CI ? undefined : 6,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  // CI shards each write a blob that the e2e-report job merges into one HTML report.
  reporter: process.env.CI ? [['blob'], ['github']] : [['list'], ['html', { open: 'never' }]],
  // One artifact folder per port: two runs in one worktree otherwise wipe each other's traces
  // (ENOENT on .playwright-artifacts) and a --grep run no longer clears test-results/screenshots/.
  outputDir: `test-results/pw-${port}`,
  use: {
    baseURL,
    locale: 'fr-FR',
    timezoneId: 'Europe/Paris',
    // Deterministic, cheaper runs; a spec that measures motion opts back in (003 R12).
    reducedMotion: 'reduce',
    launchOptions: {
      // Date and time inputs follow the browser process locale, not `locale`.
      env: { ...process.env, LANG: 'fr_FR.UTF-8', LANGUAGE: 'fr' },
      // Headless Chromium has no GPU: SwiftShader gives the scenes a WebGL2 context (003 R12).
      args: ['--enable-unsafe-swiftshader'],
    },
    trace: 'retain-on-failure',
  },
  projects: [
    {
      name: 'desktop',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } },
    },
    {
      name: 'phone',
      // Phone reruns only what differs there (layout, touch, @phone); the other suites keep their phone runs.
      grep: /@phone|@screenshots|@gallery|@scenes|@perf|@bench|@pwa/,
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 375, height: 812 },
        isMobile: true,
        hasTouch: true,
      },
    },
  ],
  webServer: {
    command: `npm run ${preview ? 'preview' : 'dev'} -- --port ${port} --strictPort`,
    url: baseURL,
    // Process env wins over .env.local in Vite, so e2e never points at a real project (004 R13).
    env: { ...process.env, VITE_SUPABASE_URL: '', VITE_SUPABASE_KEY: '' },
    reuseExistingServer: !process.env.CI,
  },
})
