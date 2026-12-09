import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: 'tests/e2e',
  testMatch: /.*\.spec\.(js|ts)/,
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  use: { baseURL: 'http://localhost:4173/', trace: 'off' },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1400, height: 900 } } },
    { name: 'ponsel', testMatch: /.*\.m\.ts/, use: { ...devices['iPhone 13'], browserName: 'chromium' } }
  ],
  webServer: { command: 'npm run preview', url: 'http://localhost:4173/', reuseExistingServer: !process.env.CI }
});
