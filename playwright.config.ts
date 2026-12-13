import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './tests/e2e',
  timeout: 90_000,
  expect: {
    timeout: 10_000,
  },
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  reporter: 'list',
  globalSetup: './tests/e2e/global-setup.ts',
  use: {
    baseURL: 'http://localhost:5174',
    trace: 'on-first-retry',
  },
  webServer: [
    {
      command: 'node ./node_modules/tsx/dist/cli.mjs backend/src/server.ts',
      port: 3002,
      timeout: 120_000,
      reuseExistingServer: false,
      env: {
        ...process.env,
        NODE_ENV: 'test',
        PORT: '3002',
        APP_URL: 'http://localhost:5174',
      },
    },
    {
      command: 'npm run dev --workspace=frontend -- --port 5174 --strictPort',
      port: 5174,
      timeout: 120_000,
      reuseExistingServer: false,
      env: {
        ...process.env,
        VITE_PORT: '5174',
        VITE_API_URL: 'http://localhost:3002',
      },
    },
  ],
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
});
