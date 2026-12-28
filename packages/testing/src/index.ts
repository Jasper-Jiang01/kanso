import {
  createEffect,
  createRoot,
  flushSync,
  mount,
  provide,
  type ContextToken,
  type ModelBlueprint,
  type Renderable,
  type Resource,
} from '@kanso/core';

export type ScopedTokenEntry<T = any> = readonly [ContextToken<T>, T];

export interface ModelHarness<M> {
  readonly model: M;
  /** Records every emitted value of a signal/derived selector in order */
  track<T>(selector: (m: M) => T): { readonly values: T[]; stop(): void };
  /** Deterministically waits until an async `$resource` leaves `'loading'` state */
  waitForResource<T>(
    selectResource: (m: M) => Resource<T>,
    timeoutMs?: number
  ): Promise<Resource<T>>;
  flush(): void;
  dispose(): void;
}

/**
 * DOM-free State-Graph test harness for isolated Kanso `model` blueprints.
 * Creates a fresh `.create(overrides)` instance so unit tests never leak state.
 */
export function testModel<S extends Record<string, unknown>>(
  blueprint: ModelBlueprint<S>,
  overrides?: Partial<Record<string, unknown>>
): ModelHarness<S & { dispose(): void }> {
  const inst = blueprint.create(overrides);
  const stoppers: Array<() => void> = [];

  return {
    model: inst,

    track<T>(selector: (m: S & { dispose(): void }) => T) {
      const values: T[] = [];
      let stop!: () => void;
      createRoot((dispose) => {
        stop = dispose;
        createEffect(() => {
          values.push(selector(inst));
        });
      });
      stoppers.push(stop);
      return { values, stop };
    },

    async waitForResource<T>(
      selectResource: (m: S & { dispose(): void }) => Resource<T>,
      timeoutMs = 3000
    ): Promise<Resource<T>> {
      const res = selectResource(inst);
      // Touch status to ensure lazy resource starts immediately
      if (res.status !== 'loading') return res;

      await new Promise<void>((resolve, reject) => {
        let disposeWatch: (() => void) | null = null;
        const timer = setTimeout(() => {
          disposeWatch?.();
          reject(new Error(`Kanso testModel: resource timed out after ${timeoutMs}ms`));
        }, timeoutMs);

        createRoot((dispose) => {
          disposeWatch = dispose;
          createEffect(() => {
            if (res.status !== 'loading') {
              clearTimeout(timer);
              queueMicrotask(() => {
                dispose();
                resolve();
              });
            }
          });
        });
      });
      flushSync();
      return res;
    },

    flush: flushSync,

    dispose() {
      for (const s of stoppers) s();
      stoppers.length = 0;
      inst.dispose();
    },
  };
}

export interface MountTestOptions {
  provide?: ScopedTokenEntry[];
  container?: HTMLElement;
}

export interface ViewHarness {
  readonly container: HTMLElement;
  html(): string;
  text(): string;
  query<E extends Element = HTMLElement>(selector: string): E | null;
  queryAll<E extends Element = HTMLElement>(selector: string): E[];
  /** Clicks an element matched by CSS selector or exact/substring button text and flushes Signals */
  press(selectorOrButtonText: string): HTMLElement;
  /** Sets input value (with optional IME composition sequence) and flushes Signals */
  type(selector: string, value: string, options?: { ime?: boolean }): HTMLInputElement | HTMLTextAreaElement;
  /** Dispatches a cancelable form submit event and flushes Signals */
  submit(selector?: string): HTMLFormElement;
  flush(): void;
  cleanup(): void;
}

/**
 * Zero-`act()` spatial view projection test harness.
 * Injects optional Owner lexical tokens (`provide`) without wrapper components and auto-flushes Signals.
 */
export function mountTest(
  viewInput: Renderable | (() => Renderable),
  options: MountTestOptions = {}
): ViewHarness {
  const ownContainer = !options.container;
  const container = options.container ?? document.createElement('div');
  if (ownContainer && !container.parentNode) {
    document.body.appendChild(container);
  }

  const dispose = mount(() => {
    if (options.provide) {
      for (const [token, val] of options.provide) {
        provide(token, val);
      }
    }
    return typeof viewInput === 'function' ? viewInput() : viewInput;
  }, container);

  return {
    container,
    html: () => container.innerHTML,
    text: () => container.textContent ?? '',
    query: <E extends Element = HTMLElement>(sel: string) => container.querySelector<E>(sel),
    queryAll: <E extends Element = HTMLElement>(sel: string) =>
      Array.from(container.querySelectorAll<E>(sel)),

    press(selectorOrButtonText: string): HTMLElement {
      let el: HTMLElement | null = null;
      try {
        el = container.querySelector<HTMLElement>(selectorOrButtonText);
      } catch {
        el = null;
      }
      if (!el) {
        const buttons = Array.from(container.querySelectorAll<HTMLElement>('button, [role="button"]'));
        el =
          buttons.find((b) => b.textContent?.trim() === selectorOrButtonText) ??
          buttons.find((b) => b.textContent?.includes(selectorOrButtonText)) ??
          null;
      }
      if (!el) {
        throw new Error(`Kanso mountTest.press: no element matched "${selectorOrButtonText}"`);
      }
      el.click();
      flushSync();
      return el;
    },

    type(selector: string, value: string, opts?: { ime?: boolean }) {
      const el = container.querySelector<HTMLInputElement | HTMLTextAreaElement>(selector);
      if (!el) {
        throw new Error(`Kanso mountTest.type: no input matched "${selector}"`);
      }
      if (opts?.ime) {
        el.dispatchEvent(new Event('compositionstart', { bubbles: true }));
        el.value = value;
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('compositionend', { bubbles: true }));
      } else {
        el.value = value;
        el.dispatchEvent(new Event('input', { bubbles: true }));
      }
      flushSync();
      return el;
    },

    submit(selector = 'form'): HTMLFormElement {
      const form = container.querySelector<HTMLFormElement>(selector);
      if (!form) {
        throw new Error(`Kanso mountTest.submit: no form matched "${selector}"`);
      }
      form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
      flushSync();
      return form;
    },

    flush: flushSync,

    cleanup() {
      dispose();
      if (ownContainer) container.remove();
    },
  };
}
