import { expect } from '@playwright/test';
import { buildTokens } from '../../scripts/build-tokens.mjs';
import { test } from './fixtures.mjs';
import { buildSync, transformSync } from 'esbuild';
import { resolve } from 'node:path';
import { readFileSync, writeFileSync } from 'node:fs';
import { scaffoldKansoProject } from '../../packages/create-kanso/dist/index.js';
import { compileKanso } from '../../packages/compiler/dist/index.js';
import * as core from '../../packages/core/dist/index.js';
import * as runtime from '../../packages/core/dist/runtime.js';
import { renderToString } from '../../packages/ssr/dist/index.js';

function bundle(contents, resolveDir = process.cwd(), platform = 'browser') {
  return buildSync({
    stdin: { contents, resolveDir, loader: 'ts' },
    alias: {
      '@kanso/core/runtime': resolve('packages/core/dist/runtime.js'),
      '@kanso/core': resolve('packages/core/dist/index.js'),
      '@kanso/ssr': resolve('packages/ssr/dist/index.js'),
    },
    bundle: true, write: false, platform, format: platform === 'node' ? 'cjs' : 'iife',
  }).outputFiles[0].text;
}

function serverHTML(code) {
  const mod = { exports: {} };
  const js = transformSync(code, { loader: 'ts', format: 'cjs' }).code;
  new Function('module', 'exports', 'require', js)(mod, mod.exports, name =>
    name === '@kanso/core/runtime' ? runtime : core
  );
  try {
    return renderToString(mod.exports.app);
  } finally {
    mod.exports.state.dispose();
  }
}

const compiler = bundle(`
  import { compileKansoBrowser } from './packages/compiler/dist/browser.js';
  window.compile = compileKansoBrowser;
`);

async function start(page, source, hydrate = false) {
  const server = hydrate ? serverHTML(compileKanso(source).code) : '';
  await page.setContent(`<main>${server}</main>`);
  if (hydrate) {
    await page.locator('input').focus();
    await page.evaluate(() => {
      window.original = [...document.querySelectorAll('main *')];
    });
    await page.addScriptTag({ content: compiler });
  }
  // Cross-frontend hydration: Oxc on the server, Sucrase + Acorn inside the page.
  const result = hydrate
    ? await page.evaluate(src => {
      const { code, css, transformed, parseError } = window.compile(src);
      return { code, css, transformed, parseError };
    }, source)
    : compileKanso(source);
  expect(result.parseError).toBeUndefined();
  expect(result.transformed).toBe(true);
  expect(result.code).toContain('_walk(');
  await page.addStyleTag({ content: result.css });
  await page.addScriptTag({ content: bundle(result.code + `
    import { mount } from '@kanso/core';
    import { hydrate } from '@kanso/ssr';
    window.stopApp = ${hydrate ? 'hydrate' : 'mount'}(app, document.querySelector('main'));
    window.state = state;
  `) });
}

test.beforeEach(async ({ page }) => {
  page.on('pageerror', error => { throw error; });
});

test('browser parser, input composition, select mount order, form and teardown', async ({ page }) => {
  await start(page, `
    import { Form, Input, Select, Option, Button, Text, For, model } from '@kanso/core';
    export const state = model({ choice: 'b', text: 'A', submitted: '', count: 0 });
    const options = [{id:'a'}, {id:'b'}];
    export const app = () => Form(
      'x', '', 'y',
      Input().attr('name', 'title').value(() => state.text).onInput(v => state.text = v),
      Select().attr('name', 'option').children(For(options, r => Option(r.id, r.id)))
        .value(() => state.choice).onChange(v => state.choice = v),
      Text(() => state.text + state.choice).width(() => state.text.length * 10),
      Button('Send').type('submit')
    ).onSubmit(data => {
      state.count++;
      state.submitted = data.get('title') + ':' + data.get('option');
    });
  `);
  const input = page.locator('input');
  await expect(page.locator('select')).toHaveValue('b');
  await expect(page.locator('p')).toHaveText('Ab');
  await input.fill('hello');
  await expect(page.locator('p')).toHaveCSS('width', '50px');
  await input.dispatchEvent('compositionstart');
  await input.evaluate(el => {
    el.value = '世界';
    el.dispatchEvent(new InputEvent('input', { bubbles: true, isComposing: true }));
  });
  await expect(page.locator('p')).toHaveText('hellob');
  await input.dispatchEvent('compositionend');
  await page.locator('select').selectOption('a');
  await expect(page.locator('p')).toHaveText('世界a');
  await page.getByRole('button', { name: 'Send' }).click();
  expect(await page.evaluate(() => [window.state.submitted, window.state.count])).toEqual(['世界:a', 1]);
  await page.evaluate(() => { window.stopApp(); window.state.dispose(); });
  await expect(page.locator('main > *')).toHaveCount(0);
});

test('real SSR adoption, focus, keyed moves, adjacent slots and event identity', async ({ page }) => {
  await start(page, `
    import { model, Column, Input, Text, When, For, Button } from '@kanso/core';
    export const state = model({ show: true, hits: 0, rows: [{id:1, label:'A'}, {id:2, label:'B'}] });
    export const app = () => Column(
      When(state.show, Input()), When(!state.show, Text('off')),
      For(state.rows, 'id', r => Button(r.label).click(() => state.hits++)),
      Text(state.hits)
    );
  `, true);
  await expect(page.locator('input')).toBeFocused();
  expect(await page.evaluate(() => window.original.every((el, i) =>
    el === document.querySelectorAll('main *')[i]))).toBe(true);
  await page.evaluate(() => {
    window.first = document.querySelector('button');
    window.state.rows.reverse();
  });
  await expect(page.locator('button')).toHaveText(['B', 'A']);
  expect(await page.evaluate(() => document.querySelectorAll('button')[1] === window.first)).toBe(true);
  await page.getByRole('button', { name: 'A' }).click();
  await expect(page.locator('p')).toHaveText('1');
  await page.evaluate(() => { window.state.show = false; window.state.rows[0].label = 'C'; });
  await expect(page.locator('main')).toHaveText('offCA1');
  await page.evaluate(() => { window.stopApp(); window.state.dispose(); });
  await expect(page.locator('main > *')).toHaveCount(0);
});

test('hydrates an empty nested list and grows from zero to one and many rows', async ({ page }) => {
  await start(page, `
    import { model, Column, Input, Text, When, For } from '@kanso/core';
    export const state = model({ show: true, rows: [], tail: 'end' });
    export const app = () => Column(Input(),
      When(state.show, Column(For(state.rows, r => Column(When(r.visible, Text(r.label)))))),
      Text(state.tail)
    );
  `, true);
  await expect(page.locator('main')).toHaveText('end');
  await page.evaluate(() => window.state.rows.push({ id: 1, label: 'A', visible: true }));
  await expect(page.locator('main')).toHaveText('Aend');
  await page.evaluate(() => {
    window.state.rows.unshift({ id: 2, label: 'B', visible: true });
    window.state.tail = '!';
  });
  await expect(page.locator('main')).toHaveText('BA!');
  await page.evaluate(() => { window.state.rows[0].visible = false; });
  await expect(page.locator('main')).toHaveText('A!');
  await page.evaluate(() => { window.state.show = false; });
  await expect(page.locator('main')).toHaveText('!');
  await expect(page.locator('input')).toBeFocused();
  expect(await page.evaluate(() => window.original.at(-1) === document.querySelector('p'))).toBe(true);
  await page.evaluate(() => { window.stopApp(); window.state.dispose(); });
  await expect(page.locator('main > *')).toHaveCount(0);
});

test('a field edit in 10,000 keyed rows writes one node and visits no keys', async ({ page }) => {
  await start(page, `
    import { model, Column, Text, For } from '@kanso/core';
    export const state = model({ rows: Array.from({length:10000}, (_,id) => ({ id, score:0 })) });
    const counts = window.counts = { keys: 0, bindings: 0 };
    const key = row => { counts.keys++; return row.id; };
    const label = row => { counts.bindings++; return row.score; };
    export const app = () => Column(For(state.rows, key, row => Text(label(row))));
  `);
  expect(await page.evaluate(() => {
    const list = document.querySelector('main > div');
    const row = list.children[5000];
    const observer = new MutationObserver(() => {});
    observer.observe(list, { subtree: true, childList: true, characterData: true });
    const before = { ...window.counts };
    window.state.rows[5000].score = 42;
    const writes = observer.takeRecords();
    observer.disconnect();
    const result = [list.children.length, before.keys, before.bindings,
      window.counts.keys - before.keys, window.counts.bindings - before.bindings,
      writes.length, writes[0]?.target === row.firstChild, row.textContent, row === list.children[5000]];
    window.stopApp();
    window.state.dispose();
    return result;
  })).toEqual([10000, 10000, 10000, 0, 1, 1, true, '42', true]);
});

test('the generated SSR starter hydrates its island on the first pointer interaction', async ({ page }, info) => {
  const targetDir = info.outputPath('island-demo');
  scaffoldKansoProject({ template: 'ssr', targetDir });
  const src = resolve(targetDir, 'src');
  const read = file => readFileSync(resolve(src, file), 'utf8');
  const shared = compileKanso(read('shared.ts'), 'shared.ts');
  expect(shared.transformed).toBe(true);
  writeFileSync(resolve(src, 'shared.ts'), shared.code);

  // Build isolated server and client bundles from the generated entry points.
  const server = { exports: {} };
  new Function('module', 'exports', bundle(read('entry-server.ts'), src, 'node'))(server, server.exports);
  const { html, stateScript } = server.exports.renderRequest();
  await page.setContent(`<main>${html}</main>${stateScript}`);
  await page.addStyleTag({ content: shared.css });
  await page.evaluate(() => { window.initialButton = document.querySelector('button'); });
  await page.addScriptTag({ content: bundle(read('entry-client.ts'), src) });

  const island = page.locator('[data-kanso-island="counter"]');
  await expect(island).not.toHaveAttribute('data-kanso-hydrated', 'true');
  await expect(island).toContainText('Island Hits: 1');
  await island.getByRole('button').click();
  await expect(island).toHaveAttribute('data-kanso-hydrated', 'true');
  await expect(island).toContainText('Island Hits: 2');
  expect(await page.evaluate(() => window.initialButton === document.querySelector('button'))).toBe(true);
  await island.getByRole('button').click();
  await expect(island).toContainText('Island Hits: 3');
});

test('browser compiler reuses identical templates while each clone tracks its own effect', async ({ page }) => {
  await page.setContent('<main></main>');
  await page.addScriptTag({ content: bundle(`
    import { createIncrementalBrowserCompiler } from './packages/compiler/dist/browser.js';
    window.session = createIncrementalBrowserCompiler();
  `) });
  const result = await page.evaluate(() => {
    const src = `import { Text, model, Column } from '@kanso/core';
      export const state = model({left:'A', right:'B'});
      const left = () => Text(state.left);
      const right = () => Text(state.right);
      export const app = () => Column([left(), right()]);`;
    const build = () => window.session.compile(src, 'clones.ts');
    build();
    const hit = build();
    return { code: hit.code, stats: window.session.stats, count: hit.stats.templatesExtracted };
  });
  expect(result.stats).toMatchObject({ hits: 1, misses: 1 });
  expect(result.count).toBe(2);
  await page.addScriptTag({ content: bundle(result.code + `
    import { mount } from '@kanso/core';
    window.state = state;
    window.stopApp = mount(app, document.querySelector('main'));
  `) });
  await expect(page.locator('p')).toHaveText(['A', 'B']);
  await page.evaluate(() => { window.state.right = 'updated'; });
  await expect(page.locator('p')).toHaveText(['A', 'updated']);
  await page.evaluate(() => { window.stopApp(); window.state.dispose(); });
  await expect(page.locator('main > *')).toHaveCount(0);
});

test('concurrent SSR inside a page leaves native DOM and styles intact', async ({ page }) => {
  await page.setContent('<main>native</main>');
  await page.addScriptTag({ content: bundle(`
    import { Match, Text, model } from '@kanso/core';
    import { renderSSR, renderSSRAsync } from '@kanso/ssr';
    import { createRouter } from './packages/router/dist/index.js';
    const url = location.href;
    window.route = renderSSR(() => {
      const router = createRouter({ routes: [], mode: 'hash', initialUrl: '/server' });
      const initial = router.path();
      router.push('/other');
      router.dispose();
      return [initial, router.path(), String(url === location.href)];
    }).html;
    const globals = [document, Node, HTMLElement, DocumentFragment];
    const unchanged = () => [document, Node, HTMLElement, DocumentFragment].every((v,i) => v === globals[i]);
    const run = async id => {
      const store = model({ id }).resource('data', s => s.id,
        key => new Promise(resolve => setTimeout(() => resolve(key), 10)));
      try {
        return await renderSSRAsync(() => Match(store.data, {
          ready: n => Text('row'+n).hover({ opacity: n/10 }),
        }), { models: {store}, includeBaseCss: false });
      } finally { store.dispose(); }
    };
    window.requests = Promise.all([run(2), run(8)]).then(([a,b]) =>
      [a.html, a.css, b.html, b.css, unchanged(), document.head.querySelectorAll('style').length]);
    window.during = unchanged();
  `) });
  expect(await page.evaluate(() => window.during)).toBe(true);
  expect(await page.evaluate(() => window.route)).toBe('/server/othertrue');
  const [left, a, right, b, after, styles] = await page.evaluate(() => window.requests);
  expect(left).toContain('row2');
  expect(right).toContain('row8');
  expect(a).toContain('opacity:0.2');
  expect(a).not.toContain('opacity:0.8');
  expect(b).toContain('opacity:0.8');
  expect(b).not.toContain('opacity:0.2');
  expect(after).toBe(true);
  expect(styles).toBe(0);
  await expect(page.locator('main')).toHaveText('native');
});

test('a production Vite bundle folds transitive tokens and remounts independent nodes', async ({ page }) => {
  const { code, slots } = await buildTokens();
  expect(slots).toBe(0);
  await page.setContent('<main></main><aside></aside>');
  await page.evaluate(async url => {
    const { run } = await import(url);
    const stop = run(document.querySelector('main'));
    window.stopOther = run(document.querySelector('aside'));
    stop();
  }, 'data:text/javascript;base64,' + Buffer.from(code).toString('base64'));
  await expect(page.locator('main')).toBeEmpty();
  await expect(page.locator('aside p')).toHaveText(['Kanso v1', 'preview']);
  await page.evaluate(() => window.stopOther());
  await expect(page.locator('aside')).toBeEmpty();
});

test('cross-module views preserve CSS, side effects, hydration and cleanup', async ({ page, browserName }) => {
  const { buildViews, moduleURL } = await import('../../scripts/build-views.mjs');
  const { loadPanel, checkMemory } = await import('../../scripts/browser-probes.mjs');
  const client = await buildViews();
  const server = await import(moduleURL((await buildViews('.', 'server')).code));
  expect(client.metrics.slots).toBe(2);
  const { html } = server.render('0');
  expect(html).not.toContain('<!--k-->');
  await loadPanel(page, client, html);
  const snapshot = target => target.locator('main *').evaluateAll(nodes => nodes.map(node => {
    const style = getComputedStyle(node);
    return [node.tagName, node.parentElement.tagName, node.textContent, node.getAttribute('type'),
      style.display, style.color, style.fontWeight, style.gap, style.padding];
  }));
  const reference = await page.context().newPage();
  try {
    const unfused = await buildViews('.', 'client', false);
    expect(unfused.metrics.slots).toBe(5);
    await loadPanel(reference, unfused);
    await reference.evaluate(() => { window.app = window.fixture.run(window.host); });
    expect(await snapshot(page)).toEqual(await snapshot(reference));
    await reference.evaluate(() => window.app.stop());
  } finally { await reference.close(); }
  const adopted = await page.evaluate(() => {
    const before = [...window.host.querySelectorAll('*')];
    window.app = window.fixture.run(window.host, true);
    return before.every((node, i) => node === window.host.querySelectorAll('*')[i]);
  });
  expect(adopted).toBe(true);
  await expect(page.getByText('Overview')).toHaveCSS('color', 'rgb(21, 101, 192)');
  await expect(page.getByText('Kanso')).toHaveCSS('font-weight', '700');
  await page.getByRole('button').click();
  await expect(page.locator('main p').last()).toHaveText('value-1');
  await page.evaluate(() => { window.app.stop(); window.app = null; });
  await expect(page.locator('main')).toBeEmpty();
  await checkMemory(page, browserName === 'chromium', 3, 100);
});
