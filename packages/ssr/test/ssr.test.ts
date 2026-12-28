import { describe, expect, it } from 'vitest';
import {
  Badge,
  Button,
  Column,
  List,
  Match,
  Row,
  Text,
  _text,
  _tpl,
  _walk,
  createSignal,
  flushSync,
  model,
} from '@kanso/core';
import {
  Island,
  dehydrateModels,
  hydrateIslands,
  hydrateModels,
  renderSSR,
  renderToStream,
  renderToString,
} from '../src/index';

describe('@kanso/ssr Server Renderer, Streaming, State Hydration & Islands', () => {
  it('renders both uncompiled primitives and AOT-compiled _tpl trees on the server', () => {
    const Counter = model({ count: 7, title: '<script>xss</script>' }).derived((s) => ({
      doubled: () => s.count * 2,
    }));

    const compiledTpl = _tpl('<section class="_card"><h2 class="_h2"> </h2><span> </span></section>');

    const res = renderSSR(
      () =>
        Column({ gap: 12 }).children(
          Text(() => Counter.title),
          (() => {
            const el = compiledTpl();
            _text(_walk(el, [0, 0]) as Text, () => `Count=${Counter.count}`);
            _text(_walk(el, [1, 0]) as Text, () => `Double=${Counter.doubled}`);
            return el;
          })(),
          Match(() => Counter.count > 5, {
            then: () => Badge('High'),
            else: () => Badge('Low'),
          }),
          List(
            () => ['A', 'B'],
            (x) => x,
            (x) => Badge(() => x())
          )
        ),
      { models: { counter: Counter } }
    );

    // HTML escaping + compiled _tpl + Match + List all rendered cleanly
    expect(res.html).toContain('&lt;script&gt;xss&lt;/script&gt;');
    expect(res.html).toContain('Count=7');
    expect(res.html).toContain('Double=14');
    expect(res.html).toContain('High');
    expect(res.html).toContain('>A</span>');
    expect(res.html).toContain('>B</span>');

    // XSS-safe serialized state script
    expect(res.stateScript).toContain('id="__KANSO_STATE__"');
    expect(res.stateScript).not.toContain('</script><script>');
    expect(res.stateScript).toContain('\\u003cscript\\u003e');

    // Rehydrate into a fresh client model instance
    const ClientCounter = Counter.create({ count: 0, title: '' });
    const snapshot = dehydrateModels({ counter: Counter });
    hydrateModels({ counter: ClientCounter }, snapshot);
    expect(ClientCounter.count).toBe(7);
    expect(ClientCounter.doubled).toBe(14);
    expect(ClientCounter.title).toBe('<script>xss</script>');

    ClientCounter.dispose();
    Counter.dispose();
  });

  it('streams chunks via Web-standard ReadableStream', async () => {
    const M = model({ step: 3 });
    const stream = renderToStream(
      [() => Row().children(Text('Header')), () => Row().children(Badge(() => `Step ${M.step}`))],
      { models: { m: M }, includeBaseCss: true }
    );

    const reader = stream.getReader();
    const decoder = new TextDecoder();
    let full = '';
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      full += decoder.decode(value, { stream: true });
    }

    expect(full).toContain('<style id="__KANSO_CSS__">');
    expect(full).toContain('Header');
    expect(full).toContain('Step 3');
    expect(full).toContain('__KANSO_STATE__');
    M.dispose();
  });

  it('hydrates Island() boundaries eagerly or lazily on first interaction while keeping static HTML untouched', () => {
    const clicks = createSignal(0);
    const CounterIsland = (props: Record<string, unknown>) =>
      Button(() => `${String(props.prefix ?? 'Clicks')}: ${clicks()}`).onPress(() =>
        clicks.set((n) => n + 1)
      );

    const ssrHtml = renderToString(() =>
      Column().children(
        Text('Pure Static Hero (0 client JS)'),
        Island('counter', CounterIsland, { props: { prefix: 'Hits' } })
      )
    );

    const host = document.createElement('div');
    host.innerHTML = ssrHtml;
    expect(host.textContent).toContain('Pure Static Hero (0 client JS)');
    expect(host.textContent).toContain('Hits: 0');

    // Lazy interaction strategy: not hydrated until user interacts!
    const dispose = hydrateIslands(
      { counter: CounterIsland },
      { root: host, strategy: 'interaction' }
    );
    const islandEl = host.querySelector('[data-kanso-island="counter"]')!;
    expect(islandEl.getAttribute('data-kanso-hydrated')).toBeNull();

    // First interaction (even a direct click with no prior pointerdown!) hydrates IN PLACE
    // and fires the click handler naturally on the preserved DOM node!
    const btnBefore = islandEl.querySelector('button')!;
    btnBefore.focus();
    btnBefore.click();
    flushSync();

    const btnAfter = islandEl.querySelector('button')!;
    expect(islandEl.getAttribute('data-kanso-hydrated')).toBe('true');
    expect(btnAfter).toBe(btnBefore); // 100% identical DOM element reference preserved!
    expect(islandEl.textContent).toBe('Hits: 1');

    // Subsequent click continues incrementing cleanly
    btnAfter.click();
    flushSync();
    expect(islandEl.textContent).toBe('Hits: 2');

    dispose();
  });

  it('isolates concurrent async SSR requests across await boundaries with scoped provide tokens', async () => {
    const { createToken, inject, view } = await import('@kanso/core');
    const { renderSSRAsync } = await import('../src/index');

    const UserBlueprint = model({ userId: 1 }).resource(
      'profile',
      (s) => s.userId,
      (id) =>
        new Promise<{ id: number; name: string }>((resolve) =>
          setTimeout(() => resolve({ id, name: id === 1 ? 'Alice' : 'Bob' }), id === 1 ? 35 : 10)
        )
    );

    const UserScope = createToken<typeof UserBlueprint>();

    const ProfilePage = view(() => {
      const m = inject(UserScope);
      return Column().children(
        Match(m.profile, {
          loading: () => Text('Loading...'),
          ready: (u) => Text(`Hello ${u.name} (#${u.id})`),
        })
      );
    });

    const reqAlice = UserBlueprint.create({ userId: 1 });
    const reqBob = UserBlueprint.create({ userId: 2 });

    // Run both async SSR renders concurrently (Alice takes longer than Bob!)
    const [resAlice, resBob] = await Promise.all([
      renderSSRAsync(ProfilePage, {
        provide: [[UserScope, reqAlice]],
        models: { user: reqAlice },
      }),
      renderSSRAsync(ProfilePage, {
        provide: [[UserScope, reqBob]],
        models: { user: reqBob },
      }),
    ]);

    expect(resAlice.html).toContain('Hello Alice (#1)');
    expect(resAlice.html).not.toContain('Bob');
    expect(resBob.html).toContain('Hello Bob (#2)');
    expect(resBob.html).not.toContain('Alice');

    reqAlice.dispose();
    reqBob.dispose();
    UserBlueprint.dispose();
  });

  it('streams initial shell immediately and flushes AsyncBoundary chunks out-of-order (fast before slow)', async () => {
    const { AsyncBoundary, renderToStreamAsync } = await import('../src/index');

    const slowPromise = new Promise<string>((resolve) =>
      setTimeout(() => resolve('SlowRecommendations'), 45)
    );
    const fastPromise = new Promise<string>((resolve) =>
      setTimeout(() => resolve('FastUserStats'), 10)
    );

    const stream = renderToStreamAsync(() =>
      Column(
        Text('Instant Shell Header'),
        AsyncBoundary(slowPromise, {
          fallback: () => Text('Loading Slow...'),
          render: (data) => Badge(data),
        }),
        AsyncBoundary(fastPromise, {
          fallback: () => Text('Loading Fast...'),
          render: (data) => Badge(data),
        })
      )
    );

    const reader = stream.getReader();
    const decoder = new TextDecoder();
    const chunks: string[] = [];
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(decoder.decode(value, { stream: true }));
    }

    // 1st chunk: instant shell + fallbacks + $KB swapper
    expect(chunks.length).toBe(3);
    expect(chunks[0]).toContain('Instant Shell Header');
    expect(chunks[0]).toContain('Loading Slow...');
    expect(chunks[0]).toContain('Loading Fast...');

    // 2nd chunk: FastUserStats (10ms) arrives BEFORE SlowRecommendations (45ms)!
    expect(chunks[1]).toContain('FastUserStats');
    expect(chunks[2]).toContain('SlowRecommendations');

    // Execute the streamed HTML + $KB inline swap logic in DOM to verify end-to-end replacement!
    const host = document.createElement('div');
    host.innerHTML = chunks.join('');
    const kbSwap = (id: string, tplId: string) => {
      const h = host.querySelector(`[data-k-async="${id}"]`);
      const p = host.querySelector(`#${tplId}`) as HTMLTemplateElement | null;
      if (h && p) {
        h.replaceWith(...p.content.childNodes);
        p.remove();
      }
    };
    kbSwap('kb_2', '__kb_tpl_kb_2');
    kbSwap('kb_1', '__kb_tpl_kb_1');

    expect(host.textContent).toContain('Instant Shell Header');
    expect(host.textContent).toContain('FastUserStats');
    expect(host.textContent).toContain('SlowRecommendations');
    expect(host.textContent).not.toContain('Loading');
  });

  it('renders responsive Picture() and inline Svg() primitives cleanly on the server', async () => {
    const { Picture, Svg } = await import('@kanso/core');
    const html = renderToString(() =>
      Column(
        Svg('<svg viewBox="0 0 16 16"><circle cx="8" cy="8" r="6"/></svg>'),
        Picture('https://cdn.example.com/pc.jpg', {
          mobile: 'https://cdn.example.com/mb.jpg',
          webp: 'https://cdn.example.com/pc.webp',
        })
          .alt('Flagship')
          .loading('lazy')
      )
    );

    expect(html).toContain('<svg viewBox="0 0 16 16"><circle cx="8" cy="8" r="6"></circle></svg>');
    expect(html).toContain('<picture class="k-pic"><source media="(max-width: 767px)" srcset="https://cdn.example.com/mb.jpg"><source type="image/webp" srcset="https://cdn.example.com/pc.webp"><img src="https://cdn.example.com/pc.jpg" alt="Flagship" loading="lazy"></picture>');
  });
});
