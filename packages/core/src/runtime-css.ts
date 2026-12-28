import { _host } from './signal.js';
// A server document owns its rules. Browser deduplication belongs to the
// actual style element, so removing it (e.g. HMR) also resets its cache.
const sheets = new WeakMap<HTMLHeadElement, { element: HTMLStyleElement; keys: Set<string> }>();

export function injectRuntimeRule(key: string, cssRule: string): void {
  const { document } = _host();
  if (!document) return;
  const serverRules = (document as Document & { _kansoStyles?: Map<string, string> })._kansoStyles;
  if (serverRules) {
    serverRules.set(key, cssRule);
    return;
  }

  const head = document.head;
  let sheet = sheets.get(head);
  if (!sheet || sheet.element.parentNode !== head) {
    let element = head.querySelector<HTMLStyleElement>('style[data-kanso-runtime]');
    if (!element) {
      element = document.createElement('style');
      element.dataset.kansoRuntime = 'true';
      head.appendChild(element);
    }
    sheet = { element, keys: new Set() };
    sheets.set(head, sheet);
  }
  if (sheet.keys.has(key)) return;
  sheet.element.appendChild(document.createTextNode(`${cssRule}\n`));
  sheet.keys.add(key);
}
