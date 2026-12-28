import { describe, expect, it, vi } from 'vitest';
import { Column, Row, Text, flushSync, mount, onCleanup } from '@kanso/core';
import { Link, RouterOutlet, createRouter, route } from '../src/index';

describe('@kanso/router Signal-Powered Type-Safe Router', () => {
  it('matches dynamic params & query reactively without remounting the same route view', () => {
    let viewMounts = 0;
    const preloaded: string[] = [];

    const router = createRouter({
      mode: 'memory',
      initialUrl: '/users/42?tab=profile',
      routes: [
        route({
          path: '/',
          view: () => Text('Home'),
        }),
        route({
          path: '/users/:id',
          preload: ({ params, query }) => {
            preloaded.push(`${params.id}:${query.tab ?? ''}`);
          },
          view: (ctx) => {
            viewMounts++;
            return Text(() => `User ${ctx.params().id} (${ctx.query().tab ?? 'none'})`);
          },
        }),
      ],
      fallback: () => Text('404 Not Found'),
    });

    const root = document.createElement('div');
    const dispose = mount(
      () =>
        Column().children(
          Row().children(Link(router, '/', 'Home'), Link(router, '/users/99?tab=posts', 'User 99')),
          RouterOutlet(router)
        ),
      root
    );

    expect(preloaded).toEqual(['42:profile']);
    expect(root.querySelector('p')?.textContent).toBe('User 42 (profile)');
    expect(viewMounts).toBe(1);

    // Navigate to another :id on the SAME route -> preload fires, params update in O(1), ZERO remount!
    const links = root.querySelectorAll('a');
    links[1].click();
    flushSync();

    expect(preloaded).toEqual(['42:profile', '99:posts']);
    expect(root.querySelector('p')?.textContent).toBe('User 99 (posts)');
    expect(viewMounts).toBe(1);
    expect(links[1].getAttribute('aria-current')).toBe('page');

    // Navigate to unknown route -> renders fallback
    router.push('/missing/page');
    flushSync();
    expect(root.querySelector('p')?.textContent).toBe('404 Not Found');

    dispose();
    router.dispose();
  });

  it('supports lazy routes, loading states, and disposes previous route owners', async () => {
    const cleaned = vi.fn();
    const router = createRouter({
      mode: 'memory',
      initialUrl: '/',
      routes: [
        route({
          path: '/',
          view: () => {
            onCleanup(cleaned);
            return Text('Start');
          },
        }),
        route({
          path: '/reports',
          loading: () => Text('Loading chunk...'),
          lazy: async () => {
            await new Promise((r) => setTimeout(r, 20));
            return () => Text('Lazy Reports Loaded');
          },
        }),
      ],
    });

    const root = document.createElement('div');
    const dispose = mount(() => RouterOutlet(router), root);
    expect(root.textContent).toBe('Start');

    router.push('/reports');
    flushSync();
    expect(cleaned).toHaveBeenCalledTimes(1);
    expect(root.textContent).toBe('Loading chunk...');

    await new Promise((r) => setTimeout(r, 35));
    flushSync();
    expect(root.textContent).toBe('Lazy Reports Loaded');

    dispose();
    router.dispose();
  });
});
