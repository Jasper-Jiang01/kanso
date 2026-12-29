import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'tests/browser',
  reporter: 'list',
  use: { trace: 'retain-on-failure' },
  projects: ['chromium', 'firefox', 'webkit'].map(browserName => ({
    name: browserName, use: { browserName },
  })),
});
