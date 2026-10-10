import { defineConfig } from '@playwright/test';

const launchOptions = process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {};
const phone = (name, width, height) => ({
  name,
  use: { browserName: 'chromium', viewport: { width, height }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, launchOptions },
});

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 60000,
  fullyParallel: true,
  workers: process.env.CI ? 2 : 2,
  reporter: [['list']],
  use: { baseURL: 'http://localhost:5174', trace: 'off' },
  webServer: { command: 'node scripts/serve.js 5174', port: 5174, reuseExistingServer: true },
  projects: [
    phone('phone-390x844', 390, 844),
    phone('small-320x568', 320, 568),
    phone('tablet-800x1280', 800, 1280),
  ],
});
