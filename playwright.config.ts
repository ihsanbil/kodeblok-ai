import { defineConfig, devices } from '@playwright/test';

/* The site has three pages: the landing page at the root, the hardware editor at hardware/ and EduBlock Game at
   game/. Tests call page.goto('./'), so each project's baseURL picks the page. */
const SITE = 'http://localhost:4173/';
const desktop = { ...devices['Desktop Chrome'], viewport: { width: 1400, height: 900 } };
const phone = { ...devices['iPhone 13'], browserName: 'chromium' as const };

export default defineConfig({
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  use: { trace: 'off' },
  projects: [
    {
      name: 'desktop',
      testDir: 'tests/e2e',
      testMatch: /.*\.spec\.(js|ts)/,
      use: { ...desktop, baseURL: SITE + 'hardware/' }
    },
    { name: 'phone', testDir: 'tests/e2e', testMatch: /.*\.m\.ts/, use: { ...phone, baseURL: SITE + 'hardware/' } },
    {
      name: 'game-desktop',
      testDir: 'game/tests/e2e',
      testMatch: /.*\.spec\.(js|ts)/,
      use: { ...desktop, baseURL: SITE + 'game/' }
    },
    {
      name: 'game-phone',
      testDir: 'game/tests/e2e',
      testMatch: /.*\.m\.ts/,
      use: { ...phone, baseURL: SITE + 'game/' }
    },
    { name: 'landing', testDir: 'landing/e2e', testMatch: /.*\.spec\.ts/, use: { ...desktop, baseURL: SITE } },
    { name: 'landing-phone', testDir: 'landing/e2e', testMatch: /.*\.spec\.ts/, use: { ...phone, baseURL: SITE } }
  ],
  webServer: { command: 'npm run preview', url: SITE, reuseExistingServer: !process.env.CI }
});
