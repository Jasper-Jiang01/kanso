// Lightweight, zero-dependency Minimal Server DOM for rendering both AOT-compiled (_tpl)
// and uncompiled Kanso views in Node.js / Edge Workers without jsdom or happy-dom.

const VOID_ELEMENTS = new Set([
  'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input',
  'link', 'meta', 'param', 'source', 'track', 'wbr',
]);

function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function escapeAttr(s: string): string {
  return escapeHtml(s).replace(/"/g, '&quot;');
}

function camelToKebab(s: string): string {
  return s.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`);
}

export class SSRNode {
  parentNode: SSRNode | null = null;
  childNodes: SSRNode[] = [];

  get firstChild(): SSRNode | null {
    return this.childNodes[0] ?? null;
  }

  get nextSibling(): SSRNode | null {
    if (!this.parentNode) return null;
    const siblings = this.parentNode.childNodes;
    const idx = siblings.indexOf(this);
    return idx >= 0 && idx + 1 < siblings.length ? siblings[idx + 1] : null;
  }

  appendChild<T extends SSRNode>(child: T): T {
    if (child instanceof SSRFragment) {
      for (const c of [...child.childNodes]) this.appendChild(c);
      return child;
    }
    child.parentNode?.removeChild(child);
    child.parentNode = this;
    this.childNodes.push(child);
    return child;
  }

  insertBefore<T extends SSRNode>(newNode: T, refNode: SSRNode | null): T {
    if (!refNode) return this.appendChild(newNode);
    if (newNode instanceof SSRFragment) {
      for (const c of [...newNode.childNodes]) this.insertBefore(c, refNode);
      return newNode;
    }
    newNode.parentNode?.removeChild(newNode);
    const idx = this.childNodes.indexOf(refNode);
    newNode.parentNode = this;
    if (idx === -1) this.childNodes.push(newNode);
    else this.childNodes.splice(idx, 0, newNode);
    return newNode;
  }

  removeChild<T extends SSRNode>(child: T): T {
    const idx = this.childNodes.indexOf(child);
    if (idx >= 0) {
      this.childNodes.splice(idx, 1);
      child.parentNode = null;
    }
    return child;
  }

  replaceChildren(...nodes: SSRNode[]): void {
    for (const c of this.childNodes) c.parentNode = null;
    this.childNodes = [];
    for (const n of nodes) this.appendChild(n);
  }

  addEventListener(): void {}
  removeEventListener(): void {}

  cloneNode(_deep = false): SSRNode {
    return new SSRNode();
  }

  toHtml(): string {
    return this.childNodes.map((c) => c.toHtml()).join('');
  }
}

export class SSRText extends SSRNode {
  data: string;
  constructor(text: string) {
    super();
    this.data = text;
  }
  override cloneNode(): SSRText {
    return new SSRText(this.data);
  }
  override toHtml(): string {
    return escapeHtml(this.data);
  }
}

export class SSRComment extends SSRNode {
  data: string;
  constructor(data: string) {
    super();
    this.data = data;
  }
  override cloneNode(): SSRComment {
    return new SSRComment(this.data);
  }
  override toHtml(): string {
    return `<!--${escapeHtml(this.data)}-->`;
  }
}

export class SSRFragment extends SSRNode {
  readonly nodeType = 11;
  append(...nodes: SSRNode[]) {
    for (const node of nodes) this.appendChild(node);
  }
  override cloneNode(deep = false): SSRFragment {
    const f = new SSRFragment();
    if (deep) for (const c of this.childNodes) f.appendChild(c.cloneNode(true));
    return f;
  }
}

class SSRClassList {
  private set = new Set<string>();
  constructor(private owner: SSRElement) {}
  syncFromString(raw: string): void {
    this.set.clear();
    for (const c of raw.split(/\s+/)) if (c) this.set.add(c);
  }
  add(...tokens: string[]): void {
    for (const t of tokens) if (t) this.set.add(t);
    this.flush();
  }
  remove(...tokens: string[]): void {
    for (const t of tokens) this.set.delete(t);
    this.flush();
  }
  toggle(token: string, force?: boolean): boolean {
    const next = force ?? !this.set.has(token);
    if (next) this.set.add(token);
    else this.set.delete(token);
    this.flush();
    return next;
  }
  private flush(): void {
    this.owner._syncClassAttr([...this.set].join(' '));
  }
  toString(): string {
    return [...this.set].join(' ');
  }
}

export class SSRElement extends SSRNode {
  tagName: string;
  attrs = new Map<string, string>();
  classList: SSRClassList;
  style: Record<string, string> & { setProperty(k: string, v: string): void };
  private _value = '';
  disabled = false;
  checked = false;
  readOnly = false;
  hidden = false;
  open = false;

  constructor(tag: string) {
    super();
    this.tagName = tag.toLowerCase();
    this.classList = new SSRClassList(this);
    const styleStore = new Map<string, string>();
    this.style = new Proxy(
      {
        setProperty(k: string, v: string) {
          if (v === '' || v == null) styleStore.delete(k);
          else styleStore.set(k, String(v));
        },
      } as Record<string, string> & { setProperty(k: string, v: string): void },
      {
        get: (target, prop) => {
          if (prop === 'setProperty') return target.setProperty;
          if (prop === 'cssText') {
            let s = '';
            for (const [k, v] of styleStore) s += `${k}:${v};`;
            return s;
          }
          if (typeof prop === 'string') return styleStore.get(camelToKebab(prop)) ?? '';
          return undefined;
        },
        set: (_target, prop, val) => {
          if (typeof prop === 'string') {
            const k = prop.startsWith('--') ? prop : camelToKebab(prop);
            if (val === '' || val == null) styleStore.delete(k);
            else styleStore.set(k, String(val));
          }
          return true;
        },
      }
    );
  }

  get id(): string {
    return this.attrs.get('id') ?? '';
  }
  set id(v: string) {
    this.setAttribute('id', v);
  }

  get className(): string {
    return this.attrs.get('class') ?? '';
  }
  set className(v: string) {
    this.classList.syncFromString(v);
    if (v) this.attrs.set('class', v);
    else this.attrs.delete('class');
  }

  _syncClassAttr(v: string): void {
    if (v) this.attrs.set('class', v);
    else this.attrs.delete('class');
  }

  get value(): string {
    return this._value;
  }
  set value(v: string) {
    this._value = String(v);
    if (this.tagName !== 'textarea') {
      this.attrs.set('value', this._value);
    }
  }

  set textContent(v: string) {
    this.replaceChildren();
    if (v !== '') this.appendChild(new SSRText(String(v)));
  }
  get textContent(): string {
    return this.childNodes.map((c) => (c instanceof SSRText ? c.data : (c as SSRElement).textContent ?? '')).join('');
  }

  set innerHTML(html: string) {
    this.replaceChildren();
    if (html) {
      for (const c of parseTemplateHtml(html).childNodes) this.appendChild(c);
    }
  }
  get innerHTML(): string {
    return this.childNodes.map((c) => c.toHtml()).join('');
  }

  setAttribute(name: string, val: string): void {
    if (name === 'class') {
      this.className = val;
      return;
    }
    this.attrs.set(name, String(val));
  }
  getAttribute(name: string): string | null {
    return this.attrs.get(name) ?? null;
  }
  hasAttribute(name: string): boolean {
    return this.attrs.has(name);
  }
  removeAttribute(name: string): void {
    if (name === 'class') this.classList.syncFromString('');
    this.attrs.delete(name);
  }

  override cloneNode(deep = false): SSRElement {
    const copy = new SSRElement(this.tagName);
    for (const [k, v] of this.attrs) copy.setAttribute(k, v);
    copy.disabled = this.disabled;
    copy.checked = this.checked;
    copy.readOnly = this.readOnly;
    copy.hidden = this.hidden;
    copy.open = this.open;
    const cssText = (this.style as unknown as { cssText: string }).cssText;
    if (cssText) copy.attrs.set('style', cssText);
    if (deep) {
      for (const c of this.childNodes) copy.appendChild(c.cloneNode(true));
    }
    return copy;
  }

  override toHtml(): string {
    const attrs = new Map(this.attrs);
    const cssText = (this.style as unknown as { cssText: string }).cssText;
    if (cssText) attrs.set('style', (attrs.get('style') ?? '') + cssText);
    if (this.disabled) attrs.set('disabled', '');
    if (this.checked) attrs.set('checked', '');
    if (this.readOnly) attrs.set('readonly', '');
    if (this.hidden) attrs.set('hidden', '');
    if (this.open) attrs.set('open', '');

    let attrOut = '';
    for (const [k, v] of attrs) {
      attrOut += v === '' ? ` ${k}` : ` ${k}="${escapeAttr(v)}"`;
    }

    if (VOID_ELEMENTS.has(this.tagName)) {
      return `<${this.tagName}${attrOut}>`;
    }
    const inner =
      this.tagName === 'textarea' && this._value && this.childNodes.length === 0
        ? escapeHtml(this._value)
        : this.childNodes.map((c) => c.toHtml()).join('');
    return `<${this.tagName}${attrOut}>${inner}</${this.tagName}>`;
  }
}

class SSRTemplateElement extends SSRElement {
  content = new SSRFragment();
  constructor() {
    super('template');
  }
  set innerHTML(html: string) {
    this.content = parseTemplateHtml(html);
  }
}

// Fast miniature HTML parser tailored for Kanso's compiler-emitted `<template>` HTML
function parseTemplateHtml(html: string): SSRFragment {
  const root = new SSRFragment();
  const stack: SSRNode[] = [root];
  let i = 0;
  const len = html.length;

  while (i < len) {
    if (html.startsWith('<!--', i)) {
      const end = html.indexOf('-->', i + 4);
      const data = end === -1 ? html.slice(i + 4) : html.slice(i + 4, end);
      stack[stack.length - 1].appendChild(new SSRComment(data));
      i = end === -1 ? len : end + 3;
      continue;
    }
    if (html[i] === '<') {
      if (html[i + 1] === '/') {
        const end = html.indexOf('>', i + 2);
        if (stack.length > 1) stack.pop();
        i = end === -1 ? len : end + 1;
        continue;
      }
      const end = html.indexOf('>', i + 1);
      const rawTag = end === -1 ? html.slice(i + 1) : html.slice(i + 1, end);
      const selfClosing = rawTag.endsWith('/');
      const clean = selfClosing ? rawTag.slice(0, -1) : rawTag;
      const spaceIdx = clean.search(/\s/);
      const tagName = (spaceIdx === -1 ? clean : clean.slice(0, spaceIdx)).toLowerCase();
      const attrPart = spaceIdx === -1 ? '' : clean.slice(spaceIdx + 1);

      const el = new SSRElement(tagName);
      const attrRe = /([a-zA-Z0-9_:-]+)(?:="([^"]*)")?/g;
      let m: RegExpExecArray | null;
      while ((m = attrRe.exec(attrPart)) !== null) {
        const k = m[1];
        const v = (m[2] ?? '').replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
        el.setAttribute(k, v);
      }

      stack[stack.length - 1].appendChild(el);
      if (!selfClosing && !VOID_ELEMENTS.has(tagName)) {
        stack.push(el);
      }
      i = end === -1 ? len : end + 1;
      continue;
    }
    const nextLt = html.indexOf('<', i);
    const rawText = nextLt === -1 ? html.slice(i) : html.slice(i, nextLt);
    const decoded = rawText.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
    stack[stack.length - 1].appendChild(new SSRText(decoded));
    i = nextLt === -1 ? len : nextLt;
  }

  return root;
}

export function createSSRDocument() {
  const head = new SSRElement('head');
  const body = new SSRElement('body');
  const documentElement = new SSRElement('html');
  (documentElement as unknown as { dataset: Record<string, string> }).dataset = {};

  return {
    _kansoStyles: new Map<string, string>(),
    head,
    body,
    documentElement,
    activeElement: null,
    createElement(tag: string) {
      return tag.toLowerCase() === 'template' ? new SSRTemplateElement() : new SSRElement(tag);
    },
    createTextNode(text: string) {
      return new SSRText(text);
    },
    createComment(data: string) {
      return new SSRComment(data);
    },
    createDocumentFragment() {
      return new SSRFragment();
    },
  };
}
