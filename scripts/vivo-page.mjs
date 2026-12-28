import { resolve } from 'node:path';

const base = 'https://kanso-shop.test/';
const root = resolve('examples/vivo/shop/dist');

export async function loadStore(page, errors) {
  page.on('pageerror', e => errors.push(e.message));
  page.on('requestfailed', r => errors.push(r.url()));
  // Load the exact Vite output with an isolated origin. Never call vivo or a payment API.
  await page.route('**/*', route => {
    const url = route.request().url();
    const path = url.slice(base.length);
    if (!url.startsWith(base) || (path && !/^assets\/[\w.-]+$/.test(path))) {
      errors.push(url);
      return route.abort();
    }
    return route.fulfill({ path: resolve(root, path || 'index.html') });
  });
  await page.goto(base);
}
