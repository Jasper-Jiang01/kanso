import { expect } from '@playwright/test';
import { loadStore } from '../../scripts/vivo-page.mjs';
import { test } from './fixtures.mjs';

const button = (page, name) => page.getByRole('button', { name, exact: true });
const problems = new WeakMap();

test.beforeEach(async ({ page }) => {
  const errors = [];
  problems.set(page, errors);
  await loadStore(page, errors);
  await expect(page.locator('.card')).toHaveCount(4);
});
test.afterEach(async ({ page }) => expect(problems.get(page)).toEqual([]));

test('storefront carousel, category, keyboard search and all 13 products', async ({ page }) => {
  const slide = page.locator('h1');
  await button(page, '上一张').click();
  await expect(slide).toContainText('Y700');
  await button(page, '下一张').click();
  await expect(slide).toContainText('X500');
  await button(page, '切换到 Pad6').click();
  await button(page, '了解更多').click();
  await expect(page.getByRole('dialog')).toContainText('vivo Pad6');
  await page.keyboard.press('Escape');
  await button(page, '查看全部').click();
  await expect(page.locator('.card')).toHaveCount(13);
  await page.locator('.card img').evaluateAll(imgs => Promise.all(imgs.map(img => img.decode())));
  await button(page.locator('.filters'), 'S 系列').click();
  await expect(page.locator('.card')).toHaveCount(3);
  await button(page, '搜索产品').click();
  const input = page.getByRole('textbox');
  await input.fill('没有这款机型');
  await expect(page.getByText('没有匹配的产品', { exact: false })).toBeVisible();
  await input.fill('x 300 PRO');
  await expect(page.locator('.result')).toHaveCount(1);
  await input.press('Enter');
  await expect(page.getByRole('dialog')).toContainText('vivo X300 Pro');
  await button(page, '去选购').click();
  await expect(page.getByRole('dialog')).toContainText('¥5,599');
  await button(page, '关闭').click();
  await button(page, '服务支持').click();
  await expect(page.getByRole('dialog')).toContainText('如何修改购物袋');
});

test('SKU reactivity, persistence, keyed removal and simulated checkout', async ({ page }) => {
  const dialog = page.getByRole('dialog');
  const add = async (upgrade = false) => {
    await button(page, '立即选购').click();
    if (upgrade) await button(page, '16GB + 512GB').click();
    await expect(dialog).toContainText(upgrade ? '¥6,999' : '¥6,499');
    await button(page, '加入购物袋').click();
    await expect(dialog).toContainText('购物袋');
  };
  await add();
  await button(page, '继续选购').click();
  await add(true);
  await button(page, '继续选购').click();
  await add(true);
  await expect(page.locator('.line')).toHaveCount(2);
  await expect(dialog).toContainText('合计 ¥20,497');
  await page.reload();
  await button(page, '购物袋，3 件').click();
  const second = await page.locator('.line').last().elementHandle();
  await button(page, '减少数量').first().click();
  await expect(page.locator('.line')).toHaveCount(1);
  expect(await second.evaluate(node => node === document.querySelector('.line'))).toBe(true);
  await expect(dialog).toContainText('合计 ¥13,998');
  await button(page, '去结算').click();
  await button(page, '返回修改').click();
  await button(page, '增加数量').click();
  await expect(dialog).toContainText('合计 ¥20,997');
  await button(page, '去结算').click();
  await button(page, '确认模拟下单').click();
  await expect(dialog).toContainText('未产生实际交易');
  await button(page, '继续浏览').click();
  await page.reload();
  await button(page, '购物袋，0 件').click();
  await expect(dialog).toContainText('购物袋还是空的');
});

test('responsive storefront, mobile menu and narrow-screen checkout', async ({ page }) => {
  for (const width of [1440, 1024, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 800 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    expect(await page.locator('.cards').evaluate(el => getComputedStyle(el).gridTemplateColumns.split(' ').length))
      .toBe(width <= 760 ? 2 : 4);
  }
  await button(page, '打开菜单').click();
  await button(page, '智能产品').click();
  await expect(page.locator('.card')).toHaveCount(4);
  await page.locator('[data-sku="vivo-watch6"]').click();
  await button(page, '去选购').click();
  await button(page, '加入购物袋').click();
  await expect(page.getByRole('dialog')).toContainText('合计 ¥1,099');
  await button(page, '减少数量').click();
  await expect(page.getByRole('dialog')).toContainText('购物袋还是空的');
  await button(page, '去逛逛').click();
  await expect(page.locator('.card')).toHaveCount(13);
});

test('quantity updates leave product grid untouched and closing releases dialog contents', async ({ page }) => {
  await button(page, '立即选购').click();
  await button(page, '加入购物袋').click();
  await expect(page.locator('.line')).toHaveCount(1);
  const result = await page.evaluate(async () => {
    const grid = document.querySelector('.cards');
    const line = document.querySelector('.line');
    let mutations = 0;
    const observer = new MutationObserver(entries => { mutations += entries.length; });
    observer.observe(grid, { childList: true, subtree: true, characterData: true, attributes: true });
    const [minus, plus] = line.querySelectorAll('button');
    for (let i = 0; i < 50; i++) {
      plus.click();
      await Promise.resolve();
      if (line.querySelector('.quantity').textContent !== '2') throw Error('Increment failed');
      minus.click();
      await Promise.resolve();
    }
    observer.disconnect();
    return { mutations, stable: line === document.querySelector('.line'), qty: line.querySelector('.quantity').textContent };
  });
  expect(result).toEqual({ mutations: 0, stable: true, qty: '1' });
  await page.keyboard.press('Escape');
  await expect(page.locator('dialog > *')).toHaveCount(0);
});

test.describe('touch shopping', () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });
  test('tap controls and discard corrupt stored SKUs', async ({ page }) => {
    await page.evaluate(() => localStorage.setItem('kanso.vivo.cart.v1', JSON.stringify({
      cart: [null, { id: 'old', version: 0, key: 'old:0', qty: 3 },
        { id: 's70', version: 0, key: 's70:0', qty: -4 }],
    })));
    await page.reload();
    await expect(button(page, '购物袋，0 件')).toBeVisible();
    await button(page, '下一张').tap();
    await button(page, '立即选购').tap();
    await expect(page.getByRole('dialog')).toContainText('vivo Pad6');
    await button(page, '加入购物袋').tap();
    await expect(page.getByRole('dialog')).toContainText('¥2,999');
    await button(page, '增加数量').tap();
    await expect(page.getByRole('dialog')).toContainText('¥5,998');
  });
});
