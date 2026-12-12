import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
  testDir: 'tests',
  fullyParallel: true,
  // Shared CI runners are slow and noisy, and these tests measure real time:
  // retry a failure there, and report it as flaky rather than hiding it.
  retries: process.env.CI ? 2 : 0,
  forbidOnly: !!process.env.CI,
  use: { baseURL: 'http://localhost:5173' },
  webServer: {
    command: 'pnpm vite demo --port 5173 --strictPort',
    url: 'http://localhost:5173/fixture.html',
    reuseExistingServer: !process.env.CI,
  },
  projects: [
    { name: 'chromium', testIgnore: /matrix/, use: { ...devices['Desktop Chrome'] } },
    { name: 'webkit', testIgnore: /matrix/, use: { ...devices['Desktop Safari'] } },
    { name: 'mobile', testIgnore: /matrix/, use: { ...devices['Pixel 7'] } },
    // Every visual combination (1,764 tests): `pnpm test:matrix`.
    { name: 'matrix', testMatch: /matrix\.spec/, use: { ...devices['Desktop Chrome'] } },
  ],
})
