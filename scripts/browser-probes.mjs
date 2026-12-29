import assert from 'node:assert/strict';
import { moduleURL } from './build-views.mjs';

export async function loadPanel(page, build, html = '') {
  await page.setContent(`<style>${build.css}</style><main>${html}</main>`);
  await page.evaluate(async url => {
    window.fixture = await import(url);
    window.host = document.querySelector('main');
    if (window.viewLoads !== 1) throw Error('View module was not initialized exactly once');
  }, moduleURL(build.code));
}

export async function churn(page, count, weak = false) {
  const result = await page.evaluate(({ count, weak }) => {
    const { host, fixture } = window;
    for (let i = 0; i < count; i++) {
      const app = fixture.run(host);
      if (weak && i % 10 === 0) window.detached.push(new WeakRef(host.firstChild));
      app.increment();
      app.stop();
    }
    return { children: host.childNodes.length, ...fixture.probe() };
  }, { count, weak });
  assert.deepEqual(result, { children: 0, live: 0, staleReads: 0 });
  return result;
}

// Collect only outside timed batches. A positive control proves that retained
// DOM roots are observable by the same WeakRef probe as the application.
export async function checkMemory(page, chromium, batches = 5, count = 200) {
  await churn(page, 100);
  if (!chromium) {
    for (let i = 0; i < batches; i++) await churn(page, count);
    return { cycles: batches * count, lifecycle: 'pass', gc: 'not measured' };
  }
  const cdp = await page.context().newCDPSession(page);
  try {
    await page.evaluate(() => {
      window.detached = [];
      window.control = document.createElement('i');
      window.controlRef = new WeakRef(window.control);
    });
    async function sample() {
      await page.evaluate(() => new Promise(done => requestAnimationFrame(() => done(true))));
      await cdp.send('HeapProfiler.collectGarbage');
      const { usedSize } = await cdp.send('Runtime.getHeapUsage');
      const dom = await cdp.send('Memory.getDOMCounters');
      return { heap: usedSize, ...dom };
    }
    const samples = [await sample()];
    for (let i = 0; i < batches; i++) {
      await churn(page, count, true);
      samples.push(await sample());
    }
    const refs = await page.evaluate(() => {
      const result = {
        positive: !!window.controlRef.deref(), sampled: window.detached.length,
        retained: window.detached.filter(r => r.deref()).length,
      };
      window.control = null;
      window.detached = [];
      return result;
    });
    await sample();
    assert.equal(refs.positive, true);
    assert.equal(await page.evaluate(() => !!window.controlRef.deref()), false);
    assert.equal(refs.retained, 0, 'Detached root retained after full GC');
    const delta = Object.fromEntries(Object.keys(samples[0]).map(k => [k, samples.at(-1)[k] - samples[0][k]]));
    assert.ok(delta.nodes <= 25 && delta.jsEventListeners <= 5 && delta.documents <= 0,
      'DOM counters grew after GC: ' + JSON.stringify(delta));
    assert.ok(delta.heap <= 1024 * 1024, 'Post-GC heap grew by over 1 MiB: ' + delta.heap);
    return { cycles: batches * count, lifecycle: 'pass', refs, samples, delta };
  } finally {
    await cdp.detach();
  }
}
