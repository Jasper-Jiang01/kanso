import { test as base } from '@playwright/test';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

// On macOS Firefox can fail before it reads Playwright's -profile argument.
// Keep profile discovery local to each worker, including parallel CI jobs.
// https://bugzilla.mozilla.org/show_bug.cgi?id=2060476
export const test = base.extend({
  launchOptions: [async ({ browserName, launchOptions }, use) => {
    if (browserName !== 'firefox') return use(launchOptions);
    const root = mkdtempSync(join(tmpdir(), 'kanso-firefox-'));
    try {
      const app = join(root, 'app');
      const local = join(root, 'local');
      mkdirSync(app);
      mkdirSync(local);
      await use({
        ...launchOptions,
        env: { ...process.env, ...launchOptions.env, MOZ_APP_DATA: app, MOZ_LOCAL_APP_DATA: local },
      });
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  }, { scope: 'worker' }],
});
