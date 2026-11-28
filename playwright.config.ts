import { defineConfig, devices } from '@playwright/test'

// E2E_PREVIEW=1 tests the production build (`npm run perf`); otherwise the dev server.
const preview = !!process.env.E2E_PREVIEW
const baseURL = preview ? 'http://localhost:4173' : 'http://localhost:5173'

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  // Each worker runs Chromium + SwiftShader WebGL; past ~6 the CPU saturates and slow
  // 001/002 drag tests time out (003 integrator measurement). Cap rather than raise timeouts.
  workers: process.env.CI ? undefined : 6,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: [['list'], ['html', { open: 'never' }]],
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
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 375, height: 812 },
        isMobile: true,
        hasTouch: true,
      },
    },
  ],
  webServer: {
    command: preview ? 'npm run preview -- --port 4173 --strictPort' : 'npm run dev -- --port 5173 --strictPort',
    url: baseURL,
    reuseExistingServer: !process.env.CI,
  },
})
