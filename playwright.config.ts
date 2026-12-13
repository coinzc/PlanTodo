import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  timeout: 45_000,
  reporter: 'list',
  use: {
    baseURL: 'http://127.0.0.1:4173',
    viewport: { width: 1440, height: 900 },
    trace: 'retain-on-failure',
  },
  projects: [
    {
      name: 'web',
      testMatch: /closed-loop\.spec\.ts$/,
      use: {
        ...devices['Desktop Chrome'],
        channel:
          !process.env.CI && process.platform === 'win32' ? 'msedge' : undefined,
        viewport: { width: 1440, height: 900 },
      },
    },
    {
      name: 'electron',
      testMatch: /electron\.smoke\.spec\.ts$/,
    },
  ],
  webServer: {
    command: 'pnpm exec vite preview --host 127.0.0.1 --port 4173 --strictPort',
    url: 'http://127.0.0.1:4173',
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
});
