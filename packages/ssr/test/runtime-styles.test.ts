import { describe, expect, it, vi } from 'vitest';
import { Column, Match, Text, model, mount } from '@kanso/core';
import { AsyncBoundary, renderSSR, renderSSRAsync, renderToStream, renderToStreamAsync } from '../src/index';

const styled = (opacity: number) => Text('item').hover({ opacity });
const noBase = { includeBaseCss: false };

describe('request-local runtime CSS', () => {
  it('deduplicates within a render and emits rules again on subsequent renders', () => {
    for (let i = 0; i < 2; i++) {
      const { css, html } = renderSSR(() => Column(styled(0.43), styled(0.43)), noBase);
      expect(css.match(/:hover/g)).toHaveLength(1);
      expect(css).toContain('opacity:0.43');
      expect(html).toContain('_hv_op_0_43');
    }
    expect(renderSSR(() => Text('plain'), noBase).css).toBe('');
  });

  it('keeps client injection independent of server renders and removed stylesheets', () => {
    const host = document.createElement('div');
    const selector = 'style[data-kanso-runtime]';
    renderSSR(() => styled(0.57), noBase);
    for (let i = 0; i < 2; i++) {
      const stop = mount(() => Column(styled(0.57), styled(0.57)), host);
      const sheet = document.head.querySelector(selector)!;
      expect(sheet.textContent?.match(/opacity:0.57/g)).toHaveLength(1);
      sheet.remove();
      stop();
    }
  });

  it('isolates interleaved SSRAsync renders including styles emitted after await', async () => {
    const render = async (opacity: number, ms: number) => {
      const store = model({ opacity }).resource('result', s => s.opacity,
        v => new Promise<number>(resolve => setTimeout(() => resolve(v), ms)));
      try {
        return await renderSSRAsync(() => Column(styled(0.1), Match(store.result, { ready: styled })),
          { ...noBase, models: { store } });
      } finally { store.dispose(); }
    };
    const [a,b] = await Promise.all([render(0.2, 15), render(0.3, 1)]);
    for (const result of [a,b]) expect(result.css).toContain('opacity:0.1');
    expect(a.css).toContain('opacity:0.2');
    expect(a.css).not.toContain('opacity:0.3');
    expect(b.css).toContain('opacity:0.3');
    expect(b.css).not.toContain('opacity:0.2');
  });

  it('emits runtime styles once per stream, including late boundaries', async () => {
    const stream = renderToStream([() => styled(0.4), () => styled(0.4)]);
    const html = await new Response(stream).text();
    expect(html.match(/opacity:0.4/g)).toHaveLength(1);
    const asyncStream = renderToStreamAsync(() => Column(styled(0.4),
      AsyncBoundary(Promise.resolve(0.7), { render: n => Column(styled(n), styled(0.4)) })));
    const chunks = await new Response(asyncStream).text();
    expect(chunks.match(/opacity:0.4/g)).toHaveLength(1);
    expect(chunks.match(/opacity:0.7/g)).toHaveLength(1);
    expect(chunks.indexOf('opacity:0.7')).toBeLessThan(chunks.indexOf('<template'));
  });
});

it('does not read or overwrite client storage from a server-owned model', () => {
  const key = 'kanso-ssr-isolation';
  const storage = { getItem: vi.fn(() => '{"id":"client"}'), setItem: vi.fn() };
  vi.stubGlobal('localStorage', storage);
  try {
    const { html } = renderSSR(() => Text(model({ id: 'server' }).persist(key).id));
    expect(html).toContain('server');
    expect(storage.getItem).not.toHaveBeenCalled();
    expect(storage.setItem).not.toHaveBeenCalled();
  } finally { vi.unstubAllGlobals(); }
});
