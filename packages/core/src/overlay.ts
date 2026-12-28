import {
  _host,
  createChildOwner,
  createEffect,
  disposeOwner,
  onCleanup,
  runWithOwner,
  type Owner,
} from './signal.js';
import { RENDER_SYMBOL, _on, type Renderable, type RenderableObject } from './dom.js';
import type { VariantToken } from './styles.js';

export interface DialogOptions {
  open: boolean | (() => boolean);
  onClose?: () => void;
  title?: string;
  ariaLabel?: string;
  closeOnBackdrop?: boolean;
  content: () => Renderable;
}

function renderToElements(v: Renderable): Node[] {
  if (v == null || typeof v === 'boolean') return [];
  if (v instanceof _host().DocumentFragment) return [...v.childNodes];
  if (v instanceof _host().Node) return [v];
  if (Array.isArray(v)) return v.flatMap(renderToElements);
  if (typeof v === 'object' && RENDER_SYMBOL in v) return renderToElements(v[RENDER_SYMBOL]());
  return [_host().document.createTextNode(String(v))];
}

export function Dialog(opts: DialogOptions): RenderableObject {
  return {
    [RENDER_SYMBOL]() {
      const { document } = _host();
      const dlg = document.createElement('dialog');
      dlg.className = 'k-dialog';
      dlg.setAttribute('aria-modal', 'true');
      if (opts.ariaLabel || opts.title) {
        dlg.setAttribute('aria-label', opts.ariaLabel ?? opts.title!);
      }

      let contentOwner: Owner | null = null;
      let lastFocus: HTMLElement | null = null;

      const clearContent = () => {
        if (contentOwner) {
          disposeOwner(contentOwner);
          contentOwner = null;
        }
        dlg.replaceChildren();
      };

      const restoreTriggerFocus = () => {
        if (lastFocus) {
          const target = lastFocus;
          lastFocus = null;
          setTimeout(() => target.focus?.(), 50);
        }
      };

      const closeModal = () => {
        if (dlg.open || dlg.hasAttribute('open')) {
          if (typeof dlg.close === 'function') {
            try {
              dlg.close();
            } catch {
              // ignore non-modal close errors
            }
          }
          dlg.removeAttribute('open');
        }
        clearContent();
      };

      const readOpen = () => (typeof opts.open === 'function' ? opts.open() : opts.open);

      _on(dlg, 'cancel', (e) => {
        e.preventDefault();
        opts.onClose?.();
        restoreTriggerFocus();
      });

      _on(dlg, 'close', () => {
        if (readOpen()) opts.onClose?.();
      });

      if (opts.closeOnBackdrop !== false) {
        _on(dlg, 'click', (e) => {
          if (e.target === dlg) {
            opts.onClose?.();
            restoreTriggerFocus();
          }
        });
      }

      createEffect(() => {
        const isOpen = readOpen();
        if (isOpen) {
          if (!dlg.open && !dlg.hasAttribute('open')) {
            lastFocus = document.activeElement instanceof _host().HTMLElement ? document.activeElement : null;
            // Blur active trigger button before `showModal()` so Chromium's C++ `HTMLDialogElement::close()`
            // does not synchronously re-focus and re-activate the trigger `<button>` during an `Enter` key press!
            lastFocus?.blur?.();
            clearContent();
            contentOwner = createChildOwner();
            const nodes = runWithOwner(contentOwner, () => renderToElements(opts.content()));
            for (const n of nodes) dlg.appendChild(n);

            if (typeof dlg.showModal === 'function') {
              try {
                dlg.showModal();
              } catch {
                dlg.setAttribute('open', '');
              }
            } else {
              dlg.setAttribute('open', '');
            }
            if (!dlg.hasAttribute('open')) dlg.setAttribute('open', '');
          }
        } else {
          closeModal();
        }
      });

      onCleanup(closeModal);
      return dlg;
    },
  };
}

// Counters follow the request document, including late stream chunks.
const sequences = new WeakMap<object, Map<string, number>>();
export function _nextId(prefix: string): string {
  const key = _host().document ?? globalThis;
  let counters = sequences.get(key);
  if (!counters) sequences.set(key, counters = new Map());
  const n = (counters.get(prefix) ?? 0) + 1;
  counters.set(prefix, n);
  return prefix + n;
}

export interface PopoverOptions {
  id?: string;
  label: string;
  variant?: VariantToken;
  content: () => Renderable;
}

export function Popover(opts: PopoverOptions): RenderableObject {
  return {
    [RENDER_SYMBOL]() {
      const id = opts.id ?? _nextId('k-pop-');
      const wrap = _host().document.createElement('div');
      wrap.className = 'k-row _row';
      wrap.style.display = 'inline-flex';
      wrap.style.position = 'relative';

      const btn = _host().document.createElement('button');
      btn.type = 'button';
      btn.className = `k-btn _btn${opts.variant ? ` k-v-${opts.variant} _v_${opts.variant}` : ''}`;
      btn.textContent = opts.label;
      btn.setAttribute('popovertarget', id);
      btn.setAttribute('aria-expanded', 'false');
      btn.setAttribute('aria-controls', id);

      const panel = _host().document.createElement('div');
      panel.id = id;
      panel.className = 'k-popover';
      panel.setAttribute('popover', 'auto');

      const panelOwner = createChildOwner();
      const nodes = runWithOwner(panelOwner, () => renderToElements(opts.content()));
      for (const n of nodes) panel.appendChild(n);
      onCleanup(() => disposeOwner(panelOwner));

      const hasNativePopover = typeof (panel as HTMLElement & { togglePopover?: () => void }).togglePopover === 'function';
      if (!hasNativePopover) {
        panel.hidden = true;
        _on(btn, 'click', () => {
          panel.hidden = !panel.hidden;
          btn.setAttribute('aria-expanded', String(!panel.hidden));
        });
      } else {
        _on(panel, 'toggle', (e) => {
          const nextState = (e as Event & { newState?: string }).newState;
          btn.setAttribute('aria-expanded', String(nextState === 'open'));
        });
      }

      wrap.appendChild(btn);
      wrap.appendChild(panel);
      return wrap;
    },
  };
}
