// @vitest-environment node
import { expect, it } from 'vitest';
import {
  Column, Match, Popover, Portal, createRoot, RawHTML, Text, _host, _tpl, createSignal, createToken,
  getTheme, inject, model, onCleanup, setTheme,
} from '@kanso/core';
import { AsyncBoundary, renderSSR, renderSSRAsync, renderToStreamAsync } from '../src/index';

function gate<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(done => { resolve = done; });
  return { promise, resolve };
}

const globals = ['document', 'Node', 'DocumentFragment', 'HTMLElement', 'Element', 'Text', 'Comment'];
const snapshot = () => globals.map(key => Object.getOwnPropertyDescriptor(globalThis, key));

it('never installs DOM globals during nested or suspended SSR and routes external writes by owner', async () => {
  const baseline = snapshot();
  const token = createToken<string>();
  const docs = new Set<Document>();
  const template = _tpl('<b>shared</b>');
  const start = gate<number>();
  const ids = Array.from({ length: 32 }, (_, i) => i + 1);
  const stores = ids.map(id => model({ id }).resource('result', s => s.id, async n => n + await start.promise));
  const cleaned: number[] = [];
  const results = stores.map((store, i) => renderSSRAsync(() => {
    const doc = _host().document;
    docs.add(doc);
    expect(snapshot()).toEqual(baseline);
    expect(getTheme()).toBe('dark');
    if (i % 2) setTheme('light');
    onCleanup(() => cleaned.push(i));
    const inner = renderSSR(() => {
      expect(_host().document).not.toBe(doc);
      expect(getTheme()).toBe('dark');
      return Text('inner');
    });
    expect(inner.html).toContain('inner');
    expect(_host().document).toBe(doc);
    return Column(template(), Match(store.result, {
      ready: value => {
        expect(_host().document).toBe(doc);
        return Text(`${inject(token)}/${value}/${getTheme()}`).hover({ opacity: (i+1)/100 });
      },
    }));
  }, { models: { store }, provide: [[token, 'user'+i]], includeBaseCss: false }));
  try {
    await Promise.resolve();
    expect(snapshot()).toEqual(baseline);
    start.resolve(100);
    const all = await Promise.all(results);
    expect(docs.size).toBe(ids.length);
    all.forEach(({ html, css, stateScript }, i) => {
      expect(html).toContain(`user${i}/${101+i}/${i%2 ? 'light' : 'dark'}`);
      expect(html).toContain('<b>shared</b>');
      expect(css).toContain('opacity:'+(i+1)/100);
      expect(css.match(/:hover/g)).toHaveLength(1);
      expect(stateScript).toContain(`"id":${i+1}`);
    });
    expect(cleaned.sort((a,b) => a-b)).toEqual(ids.map(i => i-1));
    expect(snapshot()).toEqual(baseline);
  } finally { stores.forEach(s => s.dispose()); }
});

it('isolates a failing late binding and releases both owners, including when mounting throws', async () => {
  const start = gate<string>();
  const store = model({ id: 1 }).resource('profile', s => s.id, () => start.promise);
  let disposals = 0;
  function view(fail: boolean) {
    onCleanup(() => disposals++);
    return Match(store.profile, {
      ready: data => {
        if (fail) throw new Error('late failure');
        return Text(data);
      },
    });
  }
  const options = { models: { store } };
  try {
    const bad = renderSSRAsync(() => view(true), options);
    const good = renderSSRAsync(() => view(false), options);
    start.resolve('survived');
    await expect(bad).rejects.toThrow('late failure');
    expect((await good).html).toContain('survived');
    expect(() => renderSSR(() => {
      onCleanup(() => disposals++);
      throw new Error('early failure');
    })).toThrow('early failure');
    expect(disposals).toBe(3);
  } finally { store.dispose(); }
});

it('detaches timed-out renders from later updates and supplies RawHTML with the request document', async () => {
  const state = createSignal('loading');
  const resource = { get status() { return state(); }, data: 1, refetch() {} };
  let reads = 0;
  const result = await renderSSRAsync(() => Column(
    RawHTML(doc => doc.createTextNode('local')),
    Text(() => { reads++; return state(); })
  ), { models: { test: { resource } }, timeoutMs: 2 });
  expect(result.html).toContain('local');
  expect(result.html).toContain('loading');
  state.set('ready');
  await Promise.resolve();
  expect(reads).toBe(1);
});

it('cancels late stream tasks, propagates exceptions, and keeps nested stream IDs and styles separate', async () => {
  const hold = gate<string>();
  let renders = 0;
  const reader = renderToStreamAsync(() => AsyncBoundary(hold.promise, {
    render(data) { renders++; return Text(data); },
  })).getReader();
  await reader.read();
  await reader.cancel();
  hold.resolve('never');
  await Promise.resolve();
  await Promise.resolve();
  expect(renders).toBe(0);

  const failing = renderToStreamAsync(() => AsyncBoundary(Promise.resolve(0), {
    render() { throw new Error('stream failure'); },
  }));
  await expect(new Response(failing).text()).rejects.toThrow('stream failure');
  const request = (id: number) => new Response(renderToStreamAsync(() =>
    AsyncBoundary(Promise.resolve(id), {
      render: n => Column(Text('parent'+n), AsyncBoundary(Promise.resolve(n), {
        render: value => Text('child'+value).hover({ opacity: value / 10 }),
      })),
    })
  )).text();
  const [a, b] = await Promise.all([request(2), request(7)]);
  for (const [body,id,other] of [[a,2,7], [b,7,2]] as const) {
    expect(body).toContain('child'+id);
    expect(body).not.toContain('child'+other);
    expect(body).toContain('opacity:0.'+id);
    expect(body).toContain('id="__kb_tpl_kb_1"');
    expect(body).toContain('id="__kb_tpl_kb_2"');
  }
});

it('keeps nested roots in scope and releases portaled children on disposal', () => {
  let disposed = false;
  const layout = Column({ gap: 8 }, Text('prebuilt'));
  const result = renderSSR(() => {
    const doc = _host().document;
    return createRoot(() => {
      expect(_host().document).toBe(doc);
      onCleanup(() => { disposed = true; });
      return Column(layout, Portal('body', () => Text('portaled')));
    });
  });
  expect(result.html).toContain('prebuilt');
  expect(result.html).not.toContain('portaled');
  expect(disposed).toBe(true);
});

it('shares theme and ID sequence across chunks of one response only', async () => {
  const popup = () => Popover({ label: 'open', content: () => Text('content') });
  const request = (light: boolean) => new Response(renderToStreamAsync(() => {
    if (light) setTheme('light');
    return Column(popup(), AsyncBoundary(Promise.resolve(1), {
      render: () => Column(Text(getTheme()), popup()),
    }));
  })).text();
  const [light, dark] = await Promise.all([request(true), request(false)]);
  expect(light).toContain('>light<');
  expect(dark).toContain('>dark<');
  for (const html of [light, dark]) {
    expect(html).toContain('aria-controls="k-pop-1"');
    expect(html).toContain('aria-controls="k-pop-2"');
  }
});

it('keeps a resource subscription alive past the shell and detaches it on cancellation', async () => {
  const source = createSignal<'loading' | 'ready'>('loading');
  let reads = 0;
  const resource = {
    get status() { reads++; return source(); }, data: 'ready', error: undefined, refetch() {},
  };
  const stream = () => renderToStreamAsync(() => AsyncBoundary(resource, {
    render: data => Text(data),
  }));
  const reader = stream().getReader();
  await reader.read();
  await reader.cancel();
  const before = reads;
  source.set('ready');
  await Promise.resolve();
  expect(reads).toBe(before);
  source.set('loading');
  const result = new Response(stream()).text();
  source.set('ready');
  expect(await result).toContain('>ready<');
});

it('keeps shell-owned fetches alive until the last chunk and aborts on cancellation', async () => {
  const signals: AbortSignal[] = [];
  const gate1 = gate<string>();
  const stream = () => renderToStreamAsync(() => {
    const store = model({ id: 1 }).resource('result', s => s.id, (_, ctx) => {
      signals.push(ctx.signal);
      return gate1.promise;
    });
    return AsyncBoundary(store.result, { render: text => Text(text) });
  }, { timeoutMs: 500 });
  const reader = stream().getReader();
  await reader.read();
  expect(signals[0].aborted).toBe(false);
  await reader.cancel();
  expect(signals[0].aborted).toBe(true);
  const html = new Response(stream()).text();
  gate1.resolve('fetched');
  expect(await html).toContain('>fetched<');
  expect(signals[1].aborted).toBe(true);
});

it('rejects the stream when shell cleanup throws', async () => {
  const stream = renderToStreamAsync(() => {
    onCleanup(() => { throw new Error('cleanup'); });
    return AsyncBoundary(Promise.resolve(1), { render: () => Text('done') });
  });
  await expect(new Response(stream).text()).rejects.toThrow('SSR stream cleanup failed');
});
