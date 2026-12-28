import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

// Keep Firefox profile discovery local to each worker, including parallel CI.
// https://bugzilla.mozilla.org/show_bug.cgi?id=2060476
export async function withLaunchOptions(browserName, options, use) {
  if (browserName !== 'firefox') return use(options);
  const root = mkdtempSync(join(tmpdir(), 'kanso-firefox-'));
  try {
    const app = join(root, 'app');
    const local = join(root, 'local');
    mkdirSync(app);
    mkdirSync(local);
    return await use({ ...options,
      env: { ...process.env, ...options.env, MOZ_APP_DATA: app, MOZ_LOCAL_APP_DATA: local },
    });
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}
