import { defineConfig, devices } from '@playwright/test'

/**
 * Runs against the production preview build by default.
 * E2E_BASE_URL   – test an already running server instead of starting `vite preview`.
 * E2E_CHROME     – path to a Chrome/Chromium executable (otherwise Playwright's own browser is used).
 */
const baseURL = process.env.E2E_BASE_URL ?? 'http://127.0.0.1:2000'
const executablePath = process.env.E2E_CHROME

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: { baseURL, trace: 'retain-on-failure', screenshot: 'only-on-failure' },
  projects: [
    {
      name: 'desktop-chrome',
      use: {
        ...devices['Desktop Chrome'],
        launchOptions: {
          executablePath,
          // Software GL keeps the 3D canvas working on machines without a GPU (CI, containers).
          args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
        },
      },
    },
    {
      name: 'mobile-chrome',
      testMatch: /responsive\.spec\.ts/,
      use: {
        ...devices['Pixel 7'],
        launchOptions: {
          executablePath,
          args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
        },
      },
    },
  ],
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : {
        command: 'pnpm build && pnpm preview --port 2000 --strictPort --host 127.0.0.1',
        url: baseURL,
        reuseExistingServer: !process.env.CI,
        timeout: 180_000,
      },
})
