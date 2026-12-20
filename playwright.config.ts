import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests/e2e',
  timeout: 30_000,
  use: {
    channel: process.env.REBOOT_PLAYWRIGHT_CHANNEL,
    launchOptions: { args: ['--enable-gpu', '--enable-unsafe-swiftshader'] },
    baseURL: 'http://127.0.0.1:5173',
    viewport: { width: 1440, height: 900 },
  },
  webServer: {
    command: 'node node_modules/vite/bin/vite.js --configLoader native --bypass-lock --host 127.0.0.1 --port 5173 --strictPort',
    url: 'http://127.0.0.1:5173',
    reuseExistingServer: true,
    timeout: 30_000,
  },
});
