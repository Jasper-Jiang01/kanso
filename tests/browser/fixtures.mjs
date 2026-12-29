import { test as base } from '@playwright/test';
import { withLaunchOptions } from '../../scripts/browser-env.mjs';

export const test = base.extend({
  launchOptions: [({ browserName, launchOptions }, use) =>
    withLaunchOptions(browserName, launchOptions, use), { scope: 'worker' }],
});
