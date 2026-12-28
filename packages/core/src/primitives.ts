import { createEffect } from './signal.js';
import {
  List,
  Match,
  RENDER_SYMBOL,
  _attr,
  _getH,
  _input,
  _on,
  _setH,
  _style,
  _text,
  type ReactiveItem,
  type Renderable,
  type RenderableObject,
} from './dom.js';
import {
  toCssSize,
  type AlignToken,
  type JustifyToken,
  type SurfaceToken,
  type ToneToken,
  type VariantToken,
} from './styles.js';
import { _use, type DomDirective } from './interop.js';

export type MaybeReactive<T> = T | (() => T);

export interface LayoutOptions {
  gap?: number | string;
  pad?: number | string;
  align?: AlignToken;
  justify?: JustifyToken;
  wrap?: boolean;
  cols?: number | string;
}

export interface StateStyleSpec {
  bg?: string;
  color?: string;
  fg?: string;
  borderColor?: string;
  shadow?: string;
  opacity?: number;
  scale?: number;
  translateY?: number | string;
}

export interface ResponsiveSpec {
  cols?: number | string;
  gap?: number | string;
  pad?: number | string;
  hide?: boolean;
  direction?: 'row' | 'column';
}

export type ImageFitToken = 'cover' | 'contain' | 'fill' | 'none' | 'scale-down';

export interface PictureSourceSpec {
  srcset: MaybeReactive<string>;
  media?: string;
  type?: string;
  sizes?: string;
}

export interface PictureOptions {
  dark?: MaybeReactive<string>;
  mobile?: MaybeReactive<string>;
  tablet?: MaybeReactive<string>;
  avif?: MaybeReactive<string>;
  webp?: MaybeReactive<string>;
  sources?: PictureSourceSpec[];
}

function normalizePictureSources(opts: PictureOptions): PictureSourceSpec[] {
  const out: PictureSourceSpec[] = [];
  if (opts.dark !== undefined) out.push({ media: '(prefers-color-scheme: dark)', srcset: opts.dark });
  if (opts.mobile !== undefined) out.push({ media: '(max-width: 767px)', srcset: opts.mobile });
  if (opts.tablet !== undefined) out.push({ media: '(max-width: 1023px)', srcset: opts.tablet });
  if (opts.avif !== undefined) out.push({ type: 'image/avif', srcset: opts.avif });
  if (opts.webp !== undefined) out.push({ type: 'image/webp', srcset: opts.webp });
  if (opts.sources) out.push(...opts.sources);
  return out;
}

type CssStyleKey = Exclude<
  keyof CSSStyleDeclaration,
  | 'length'
  | 'parentRule'
  | 'getPropertyPriority'
  | 'getPropertyValue'
  | 'item'
  | 'removeProperty'
  | 'setProperty'
  | number
>;

export type CssProps = {
  [K in CssStyleKey]?: MaybeReactive<string | number>;
} & Record<`--${string}`, MaybeReactive<string | number>>;

const UNITLESS_CSS_PROPS = new Set([
  'zIndex',
  'opacity',
  'flex',
  'flexGrow',
  'flexShrink',
  'fontWeight',
  'lineHeight',
  'order',
  'zoom',
  'scale',
  'gridColumn',
  'gridRow',
  'aspectRatio',
]);

function formatCssPropValue(prop: string, val: string | number): string {
  if (typeof val === 'number' && val !== 0 && !prop.startsWith('--') && !UNITLESS_CSS_PROPS.has(prop)) {
    return `${val}px`;
  }
  return String(val);
}

const runtimeInjectedRules = new Set<string>();
function injectRuntimeRule(key: string, cssRule: string): void {
  if (typeof document === 'undefined' || runtimeInjectedRules.has(key)) return;
  runtimeInjectedRules.add(key);
  let styleEl = document.head.querySelector('style[data-kanso-runtime]') as HTMLStyleElement | null;
  if (!styleEl) {
    styleEl = document.createElement('style');
    styleEl.dataset.kansoRuntime = 'true';
    document.head.appendChild(styleEl);
  }
  styleEl.appendChild(document.createTextNode(`${cssRule}\n`));
}

function tok(v: string): string {
  return v.toLowerCase().replace(/[^a-z0-9_-]/g, '_').replace(/_+/g, '_').replace(/^_|_$/g, '');
}

export type KeyframeSteps = Record<string, Record<string, string | number>>;

function camelToKebabProp(prop: string): string {
  return prop.startsWith('--') ? prop : prop.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`);
}

function hashStr(s: string): string {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h) ^ s.charCodeAt(i);
  return (h >>> 0).toString(36);
}

/**
 * Declares a deduplicated `@keyframes` animation in pure TypeScript (zero CSS files)
 * and returns the animation name for `.animate(\`${spin} 1s linear infinite\`)`.
 */
export function keyframes(steps: KeyframeSteps): string;
export function keyframes(name: string, steps: KeyframeSteps): string;
export function keyframes(
  nameOrSteps: string | KeyframeSteps,
  maybeSteps?: KeyframeSteps
): string {
  const steps = (typeof nameOrSteps === 'string' ? maybeSteps : nameOrSteps) ?? {};
  let body = '';
  for (const [stop, props] of Object.entries(steps)) {
    let decls = '';
    for (const [k, v] of Object.entries(props)) {
      decls += `${camelToKebabProp(k)}:${formatCssPropValue(k, v)};`;
    }
    body += `${stop}{${decls}}`;
  }
  const kfName =
    typeof nameOrSteps === 'string' ? nameOrSteps : `kf_${hashStr(body)}`;
  injectRuntimeRule(`@kf:${kfName}`, `@keyframes ${kfName}{${body}}`);
  return kfName;
}

type Mod = { kind: string; val: unknown };

export class ViewBuilder implements RenderableObject {
  private _tag: string;
  private _baseClass: string;
  private _content: MaybeReactive<string | number> | undefined;
  private _opts: LayoutOptions;
  private _mods: Mod[] = [];
  private _children: Renderable[] = [];
  private _src: MaybeReactive<string> | undefined;
  private _rawHtml: MaybeReactive<string> | undefined;
  private _pictureOpts: PictureOptions | undefined;

  constructor(
    tag: string,
    baseClass: string,
    opts: LayoutOptions = {},
    content?: MaybeReactive<string | number>,
    src?: MaybeReactive<string>,
    rawHtml?: MaybeReactive<string>,
    pictureOpts?: PictureOptions
  ) {
    this._tag = tag;
    this._baseClass = baseClass;
    this._opts = opts;
    this._content = content;
    this._src = src;
    this._rawHtml = rawHtml;
    this._pictureOpts = pictureOpts;
  }

  as(tag: string): this {
    this._tag = tag;
    return this;
  }
  gap(v: MaybeReactive<number | string>): this {
    this._mods.push({ kind: 'gap', val: v });
    return this;
  }
  pad(v: MaybeReactive<number | string>): this {
    this._mods.push({ kind: 'pad', val: v });
    return this;
  }
  padX(v: MaybeReactive<number | string>): this {
    this._mods.push({ kind: 'padX', val: v });
    return this;
  }
  padY(v: MaybeReactive<number | string>): this {
    this._mods.push({ kind: 'padY', val: v });
    return this;
  }
  width(v: MaybeReactive<number | string>): this {
    this._mods.push({ kind: 'width', val: v });
    return this;
  }
  height(v: MaybeReactive<number | string>): this {
    this._mods.push({ kind: 'height', val: v });
    return this;
  }
  maxWidth(v: MaybeReactive<number | string>): this {
    this._mods.push({ kind: 'maxWidth', val: v });
    return this;
  }
  maxHeight(v: MaybeReactive<number | string>): this {
    this._mods.push({ kind: 'maxHeight', val: v });
    return this;
  }
  scrollY(): this {
    this._mods.push({ kind: 'scrollY', val: true });
    return this;
  }
  size(v: MaybeReactive<number | string>): this {
    this._mods.push({ kind: 'size', val: v });
    return this;
  }
  grow(v = true): this {
    this._mods.push({ kind: 'grow', val: v });
    return this;
  }
  shrink(v = 0): this {
    this._mods.push({ kind: 'shrink', val: v });
    return this;
  }
  pointer(v = true): this {
    this._mods.push({ kind: 'pointer', val: v });
    return this;
  }
  clamp(lines: number): this {
    this._mods.push({ kind: 'clamp', val: lines });
    return this;
  }
  sticky(top: number | string = 0): this {
    this._mods.push({ kind: 'sticky', val: top });
    return this;
  }
  shadow(v: MaybeReactive<string>): this {
    this._mods.push({ kind: 'shadow', val: v });
    return this;
  }
  overflowHidden(): this {
    this._mods.push({ kind: 'overflowHidden', val: true });
    return this;
  }
  clip(): this {
    return this.overflowHidden();
  }
  transition(v = 'all .25s cubic-bezier(.22,1,.36,1)'): this {
    this._mods.push({ kind: 'transition', val: v });
    return this;
  }
  unstyled(): this {
    this._mods.push({ kind: 'unstyled', val: true });
    return this;
  }
  group(): this {
    this._mods.push({ kind: 'group', val: true });
    return this;
  }
  groupHover(spec: StateStyleSpec): this {
    this._mods.push({ kind: 'groupHover', val: spec });
    return this;
  }
  align(v: AlignToken): this {
    this._mods.push({ kind: 'align', val: v });
    return this;
  }
  justify(v: JustifyToken): this {
    this._mods.push({ kind: 'justify', val: v });
    return this;
  }
  wrap(v = true): this {
    this._mods.push({ kind: 'wrap', val: v });
    return this;
  }
  surface(v: SurfaceToken): this {
    this._mods.push({ kind: 'surface', val: v });
    return this;
  }
  tone(v: MaybeReactive<ToneToken>): this {
    this._mods.push({ kind: 'tone', val: v });
    return this;
  }
  variant(v: MaybeReactive<VariantToken>): this {
    this._mods.push({ kind: 'variant', val: v });
    return this;
  }
  bg(v: MaybeReactive<string>): this {
    this._mods.push({ kind: 'bg', val: v });
    return this;
  }
  color(v: MaybeReactive<string>): this {
    this._mods.push({ kind: 'color', val: v });
    return this;
  }
  radius(v: MaybeReactive<number | string>): this {
    this._mods.push({ kind: 'radius', val: v });
    return this;
  }
  round(v: 'full' | number = 'full'): this {
    this._mods.push({ kind: 'round', val: v });
    return this;
  }
  border(v: MaybeReactive<string> = '1px solid var(--k-border)'): this {
    this._mods.push({ kind: 'border', val: v });
    return this;
  }
  font(v: MaybeReactive<number | string>): this {
    this._mods.push({ kind: 'font', val: v });
    return this;
  }
  bold(v = true): this {
    this._mods.push({ kind: 'bold', val: v });
    return this;
  }
  mono(v = true): this {
    this._mods.push({ kind: 'mono', val: v });
    return this;
  }
  opacity(v: MaybeReactive<number>): this {
    this._mods.push({ kind: 'opacity', val: v });
    return this;
  }
  hover(spec: StateStyleSpec): this {
    this._mods.push({ kind: 'pseudo', val: ['hover', spec] });
    return this;
  }
  focus(spec: StateStyleSpec): this {
    this._mods.push({ kind: 'pseudo', val: ['focus', spec] });
    return this;
  }
  active(spec: StateStyleSpec): this {
    this._mods.push({ kind: 'pseudo', val: ['active', spec] });
    return this;
  }
  sm(spec: ResponsiveSpec): this {
    this._mods.push({ kind: 'bp', val: ['sm', 640, spec] });
    return this;
  }
  md(spec: ResponsiveSpec): this {
    this._mods.push({ kind: 'bp', val: ['md', 768, spec] });
    return this;
  }
  lg(spec: ResponsiveSpec): this {
    this._mods.push({ kind: 'bp', val: ['lg', 1024, spec] });
    return this;
  }
  dark(spec: StateStyleSpec): this {
    this._mods.push({ kind: 'dark', val: spec });
    return this;
  }
  animate(v: MaybeReactive<string>): this {
    this._mods.push({ kind: 'animate', val: v });
    return this;
  }
  container(name?: string): this {
    this._mods.push({ kind: 'container', val: name ?? '' });
    return this;
  }
  cq(minWidth: number, spec: ResponsiveSpec): this {
    this._mods.push({ kind: 'cq', val: [minWidth, spec] });
    return this;
  }
  use<El extends HTMLElement = HTMLElement, Opts = void>(
    directive: DomDirective<El, Opts>,
    ...args: Opts extends void ? [] : [MaybeReactive<Opts>]
  ): this {
    this._mods.push({ kind: 'use', val: [directive, args[0]] });
    return this;
  }
  heading(level: 1 | 2 | 3 = 2): this {
    this._tag = `h${level}`;
    this._mods.push({ kind: 'heading', val: level });
    return this;
  }
  center(): this {
    this._mods.push({ kind: 'marginX', val: 'auto' });
    return this;
  }
  tabular(): this {
    this._mods.push({ kind: 'tabular', val: true });
    return this;
  }

  // Conversational ("说话式") Pythonic shorthand modifiers
  between(): this {
    return this.align('center').justify('between');
  }
  middle(): this {
    return this.align('center');
  }
  card(): this {
    return this.surface('card');
  }
  panel(): this {
    return this.surface('panel');
  }
  pill(): this {
    return this.round('full');
  }
  muted(): this {
    return this.tone('muted');
  }
  success(): this {
    return this.tone('success');
  }
  primary(): this {
    return this._tag === 'button' ? this.variant('primary') : this.tone('primary');
  }
  secondary(): this {
    return this.variant('secondary');
  }
  ghost(): this {
    return this.variant('ghost');
  }
  danger(): this {
    return this._tag === 'button' ? this.variant('danger') : this.tone('danger');
  }
  strike(): this {
    this._mods.push({ kind: 'textDeco', val: 'line-through' });
    return this;
  }
  underline(): this {
    this._mods.push({ kind: 'textDeco', val: 'underline' });
    return this;
  }
  fullWidth(): this {
    return this.width('100%');
  }
  fullHeight(): this {
    return this.height('100%');
  }
  role(v: MaybeReactive<string>): this {
    return this.attr('role', v);
  }
  attr(name: string, v: MaybeReactive<string | number | boolean>): this {
    this._mods.push({ kind: 'attr', val: [name, v] });
    return this;
  }
  on<K extends keyof HTMLElementEventMap>(
    event: K,
    fn: (e: HTMLElementEventMap[K]) => void
  ): this;
  on(event: string, fn: (e: Event) => void): this;
  on(event: string, fn: (e: any) => void): this {
    this._mods.push({ kind: 'on', val: [event, fn] });
    return this;
  }
  click(fn: (e: MouseEvent) => void): this {
    return this.onPress(fn);
  }
  dblclick(fn: (e: MouseEvent) => void): this {
    return this.onDblClick(fn);
  }
  enter(fn: (e: MouseEvent) => void): this {
    return this.onMouseEnter(fn);
  }
  leave(fn: (e: MouseEvent) => void): this {
    return this.onMouseLeave(fn);
  }
  ref<E extends HTMLElement = HTMLElement>(fn: (el: E) => void): this {
    this._mods.push({ kind: 'ref', val: fn });
    return this;
  }
  autofocus(enabled = true): this {
    this._mods.push({ kind: 'autofocus', val: enabled });
    return this;
  }
  draggable(enabled: MaybeReactive<boolean> = true): this {
    this._mods.push({ kind: 'draggable', val: enabled });
    return this;
  }
  placeholder(v: string): this {
    this._mods.push({ kind: 'placeholder', val: v });
    return this;
  }
  type(v: string): this {
    this._mods.push({ kind: 'type', val: v });
    return this;
  }
  name(v: string): this {
    this._mods.push({ kind: 'name', val: v });
    return this;
  }
  rows(v: number): this {
    this._mods.push({ kind: 'rows', val: v });
    return this;
  }
  forId(v: string): this {
    this._mods.push({ kind: 'forId', val: v });
    return this;
  }
  value(v: MaybeReactive<string>): this {
    this._mods.push({ kind: 'value', val: v });
    return this;
  }
  checked(v: MaybeReactive<boolean>): this {
    this._mods.push({ kind: 'checked', val: v });
    return this;
  }
  disabled(v: MaybeReactive<boolean>): this {
    this._mods.push({ kind: 'disabled', val: v });
    return this;
  }
  alt(v: MaybeReactive<string>): this {
    this._mods.push({ kind: 'alt', val: v });
    return this;
  }
  srcset(v: MaybeReactive<string>): this {
    this._mods.push({ kind: 'srcset', val: v });
    return this;
  }
  sizes(v: MaybeReactive<string>): this {
    this._mods.push({ kind: 'sizes', val: v });
    return this;
  }
  loading(v: 'lazy' | 'eager'): this {
    this._mods.push({ kind: 'loading', val: v });
    return this;
  }
  decoding(v: 'async' | 'sync' | 'auto'): this {
    this._mods.push({ kind: 'decoding', val: v });
    return this;
  }
  fit(v: ImageFitToken): this {
    this._mods.push({ kind: 'fit', val: v });
    return this;
  }
  aria(name: string, v: MaybeReactive<string>): this {
    this._mods.push({ kind: 'aria', val: [name, v] });
    return this;
  }
  id(v: string): this {
    this._mods.push({ kind: 'id', val: v });
    return this;
  }
  class(v: string): this {
    this._mods.push({ kind: 'class', val: v });
    return this;
  }
  css(styles: CssProps): this {
    this._mods.push({ kind: 'css', val: styles });
    return this;
  }
  onPress(fn: (e: MouseEvent) => void): this {
    this._mods.push({ kind: 'onPress', val: fn });
    return this;
  }
  onInput(fn: (value: string, e: Event) => void): this {
    this._mods.push({ kind: 'onInput', val: fn });
    return this;
  }
  onChange(fn: (value: string, checked: boolean, e: Event) => void): this {
    this._mods.push({ kind: 'onChange', val: fn });
    return this;
  }
  onSubmit(fn: (data: FormData, e: SubmitEvent) => void): this {
    this._mods.push({ kind: 'onSubmit', val: fn });
    return this;
  }
  onKeyDown(fn: (e: KeyboardEvent) => void): this {
    this._mods.push({ kind: 'onKeyDown', val: fn });
    return this;
  }
  onDblClick(fn: (e: MouseEvent) => void): this {
    this._mods.push({ kind: 'onDblClick', val: fn });
    return this;
  }
  onBlur(fn: (e: FocusEvent) => void): this {
    this._mods.push({ kind: 'onBlur', val: fn });
    return this;
  }
  onFocus(fn: (e: FocusEvent) => void): this {
    this._mods.push({ kind: 'onFocus', val: fn });
    return this;
  }
  onMouseEnter(fn: (e: MouseEvent) => void): this {
    this._mods.push({ kind: 'onMouseEnter', val: fn });
    return this;
  }
  onMouseLeave(fn: (e: MouseEvent) => void): this {
    this._mods.push({ kind: 'onMouseLeave', val: fn });
    return this;
  }
  onDragStart(fn: (e: DragEvent) => void): this {
    this._mods.push({ kind: 'onDragStart', val: fn });
    return this;
  }
  onDragEnd(fn: (e: DragEvent) => void): this {
    this._mods.push({ kind: 'onDragEnd', val: fn });
    return this;
  }
  onDragOver(fn: (e: DragEvent) => void): this {
    this._mods.push({ kind: 'onDragOver', val: fn });
    return this;
  }
  onDragLeave(fn: (e: DragEvent) => void): this {
    this._mods.push({ kind: 'onDragLeave', val: fn });
    return this;
  }
  onDrop(fn: (e: DragEvent) => void): this {
    this._mods.push({ kind: 'onDrop', val: fn });
    return this;
  }
  children(...items: Renderable[]): this {
    this._children.push(...items);
    return this;
  }

  // Uncompiled runtime fallback DOM creation (supports in-place SSR DOM adoption!)
  [RENDER_SYMBOL](): Node {
    const candidate = _getH();
    const adopting =
      candidate instanceof HTMLElement && candidate.tagName.toLowerCase() === this._tag;
    if (adopting) _setH(null);
    const el = adopting ? candidate : document.createElement(this._tag);
    const nextSiblingAfterSelf = adopting ? candidate.nextSibling : null;
    if (!adopting && this._baseClass) el.classList.add(this._baseClass);

    const o = this._opts;
    if (o.gap !== undefined) el.style.gap = toCssSize(o.gap);
    if (o.pad !== undefined) el.style.padding = toCssSize(o.pad);
    if (o.align) el.classList.add(`k-al-${o.align}`);
    if (o.justify) el.classList.add(`k-ju-${o.justify}`);
    if (o.wrap) el.classList.add('k-wrap');
    if (o.cols !== undefined) {
      el.style.gridTemplateColumns =
        typeof o.cols === 'number' ? `repeat(${o.cols}, minmax(0, 1fr))` : o.cols;
    }

    let pictureImgEl: HTMLElement | null = null;
    if (this._pictureOpts !== undefined) {
      const sources = normalizePictureSources(this._pictureOpts);
      if (!adopting) {
        for (const s of sources) {
          const srcEl = document.createElement('source');
          if (s.media) srcEl.setAttribute('media', s.media);
          if (s.type) srcEl.setAttribute('type', s.type);
          if (s.sizes) srcEl.setAttribute('sizes', s.sizes);
          if (typeof s.srcset === 'function') _attr(srcEl, 'srcset', s.srcset);
          else srcEl.setAttribute('srcset', s.srcset);
          el.appendChild(srcEl);
        }
        pictureImgEl = document.createElement('img');
        el.appendChild(pictureImgEl);
      } else {
        const existingSources = Array.from(el.childNodes).filter(
          (n): n is HTMLElement => n instanceof HTMLElement && n.tagName.toLowerCase() === 'source'
        );
        sources.forEach((s, idx) => {
          const target = existingSources[idx];
          if (target && typeof s.srcset === 'function') _attr(target, 'srcset', s.srcset);
        });
        pictureImgEl =
          Array.from(el.childNodes).find(
            (n): n is HTMLElement => n instanceof HTMLElement && n.tagName.toLowerCase() === 'img'
          ) ?? null;
      }
      if (pictureImgEl && this._src !== undefined) {
        if (typeof this._src === 'function') _attr(pictureImgEl, 'src', this._src);
        else if (!adopting) pictureImgEl.setAttribute('src', this._src);
      }
    } else if (this._src !== undefined) {
      if (typeof this._src === 'function') {
        _attr(el, 'src', this._src);
      } else {
        el.setAttribute('src', this._src);
      }
    }

    if (this._rawHtml !== undefined) {
      if (typeof this._rawHtml === 'function') {
        const getter = this._rawHtml;
        createEffect(() => {
          el.innerHTML = getter();
        });
      } else if (!adopting) {
        el.innerHTML = this._rawHtml;
      }
    }

    if (this._content !== undefined) {
      if (typeof this._content === 'function') {
        const existingText =
          adopting && el.firstChild && el.firstChild.nodeType === 3
            ? (el.firstChild as Text)
            : null;
        const t = existingText ?? document.createTextNode('');
        if (!existingText) el.appendChild(t);
        _text(t, this._content);
      } else if (!adopting) {
        el.textContent = String(this._content);
      }
    }

    let deferredValue: MaybeReactive<string> | undefined;
    let hasDragOver = false;
    let hasDrop = false;

    for (const m of this._mods) {
      const v = m.val;
      switch (m.kind) {
        case 'gap':
          if (typeof v === 'function') _style(el, 'gap', () => toCssSize((v as () => number | string)()));
          else el.style.gap = toCssSize(v as number | string);
          break;
        case 'pad':
          if (typeof v === 'function') _style(el, 'padding', () => toCssSize((v as () => number | string)()));
          else el.style.padding = toCssSize(v as number | string);
          break;
        case 'padX':
          if (typeof v === 'function') {
            _style(el, 'paddingLeft', () => toCssSize((v as () => number | string)()));
            _style(el, 'paddingRight', () => toCssSize((v as () => number | string)()));
          } else {
            el.style.paddingLeft = el.style.paddingRight = toCssSize(v as number | string);
          }
          break;
        case 'padY':
          if (typeof v === 'function') {
            _style(el, 'paddingTop', () => toCssSize((v as () => number | string)()));
            _style(el, 'paddingBottom', () => toCssSize((v as () => number | string)()));
          } else {
            el.style.paddingTop = el.style.paddingBottom = toCssSize(v as number | string);
          }
          break;
        case 'width':
          if (typeof v === 'function') _style(el, 'width', () => toCssSize((v as () => number | string)()));
          else el.style.width = toCssSize(v as number | string);
          break;
        case 'height':
          if (typeof v === 'function') _style(el, 'height', () => toCssSize((v as () => number | string)()));
          else el.style.height = toCssSize(v as number | string);
          break;
        case 'maxWidth':
          if (typeof v === 'function') _style(el, 'maxWidth', () => toCssSize((v as () => number | string)()));
          else el.style.maxWidth = toCssSize(v as number | string);
          break;
        case 'maxHeight':
          if (typeof v === 'function') _style(el, 'maxHeight', () => toCssSize((v as () => number | string)()));
          else el.style.maxHeight = toCssSize(v as number | string);
          break;
        case 'scrollY':
          el.style.overflowY = 'auto';
          break;
        case 'size':
          if (typeof v === 'function') {
            _style(el, 'width', () => toCssSize((v as () => number | string)()));
            _style(el, 'height', () => toCssSize((v as () => number | string)()));
          } else {
            el.style.width = el.style.height = toCssSize(v as number | string);
          }
          break;
        case 'grow':
          if (v) el.classList.add('k-grow');
          break;
        case 'shrink':
          el.style.flexShrink = String(v);
          break;
        case 'pointer':
          if (v) el.style.cursor = 'pointer';
          break;
        case 'clamp':
          el.style.display = '-webkit-box';
          el.style.webkitLineClamp = String(v);
          (el.style as unknown as Record<string, string>).webkitBoxOrient = 'vertical';
          el.style.overflow = 'hidden';
          break;
        case 'sticky':
          el.style.position = 'sticky';
          el.style.top = toCssSize(v as number | string);
          el.style.zIndex = '40';
          break;
        case 'shadow':
          if (typeof v === 'function') _style(el, 'boxShadow', v as () => string);
          else el.style.boxShadow = v as string;
          break;
        case 'overflowHidden':
          el.style.overflow = 'hidden';
          break;
        case 'transition':
          el.style.transition = v as string;
          break;
        case 'unstyled':
          el.classList.remove('k-btn');
          el.classList.add('k-unstyled');
          break;
        case 'group':
          el.classList.add('k-group');
          break;
        case 'groupHover': {
          const spec = v as StateStyleSpec;
          const add = (tag: string, decl: string) => {
            const cls = `_gh_${tag}`;
            injectRuntimeRule(cls, `.k-group:hover .${cls}{${decl}}`);
            el.classList.add(cls);
          };
          const fgColor = spec.fg ?? spec.color;
          if (spec.bg !== undefined) add(`bg_${tok(spec.bg)}`, `background:${spec.bg}`);
          if (fgColor !== undefined) add(`c_${tok(fgColor)}`, `color:${fgColor}`);
          if (spec.borderColor !== undefined)
            add(`bc_${tok(spec.borderColor)}`, `border-color:${spec.borderColor}`);
          if (spec.shadow !== undefined)
            add(`sd_${tok(spec.shadow)}`, `box-shadow:${spec.shadow}`);
          if (spec.opacity !== undefined)
            add(`op_${tok(String(spec.opacity))}`, `opacity:${spec.opacity}`);
          if (spec.scale !== undefined || spec.translateY !== undefined) {
            const pts: string[] = [];
            if (spec.scale !== undefined) pts.push(`scale(${spec.scale})`);
            if (spec.translateY !== undefined) pts.push(`translateY(${toCssSize(spec.translateY)})`);
            const tf = pts.join(' ');
            add(`tf_${tok(tf)}`, `transform:${tf}`);
          }
          break;
        }
        case 'align':
          el.classList.add(`k-al-${v as string}`);
          break;
        case 'justify':
          el.classList.add(`k-ju-${v as string}`);
          break;
        case 'wrap':
          if (v) el.classList.add('k-wrap');
          break;
        case 'surface':
          el.classList.add(`k-s-${v as string}`);
          break;
        case 'tone':
          if (typeof v === 'function') {
            _style(el, 'color', () => {
              const t = (v as () => ToneToken)();
              return t === 'default' ? 'var(--k-text)' : `var(--k-${t})`;
            });
          } else {
            el.classList.add(`k-t-${v as string}`);
          }
          break;
        case 'variant':
          if (typeof v === 'function') {
            let prev = '';
            _style(el, '--k-v-sync', () => {
              const next = `k-v-${(v as () => VariantToken)()}`;
              if (prev && prev !== next) el.classList.remove(prev);
              el.classList.add((prev = next));
              return '';
            });
          } else {
            el.classList.add(`k-v-${v as string}`);
          }
          break;
        case 'bg':
          if (typeof v === 'function') _style(el, 'background', v as () => string);
          else el.style.background = v as string;
          break;
        case 'color':
          if (typeof v === 'function') _style(el, 'color', v as () => string);
          else el.style.color = v as string;
          break;
        case 'radius':
          if (typeof v === 'function') _style(el, 'borderRadius', () => toCssSize((v as () => number | string)()));
          else el.style.borderRadius = toCssSize(v as number | string);
          break;
        case 'round':
          if (v === 'full') el.classList.add('k-round-full');
          else el.style.borderRadius = toCssSize(v as number);
          break;
        case 'border':
          if (typeof v === 'function') _style(el, 'border', v as () => string);
          else el.style.border = v as string;
          break;
        case 'font':
          if (typeof v === 'function') _style(el, 'fontSize', () => toCssSize((v as () => number | string)()));
          else el.style.fontSize = toCssSize(v as number | string);
          break;
        case 'bold':
          if (v) el.classList.add('k-bold');
          break;
        case 'mono':
          if (v) el.classList.add('k-mono');
          break;
        case 'opacity':
          if (typeof v === 'function') _style(el, 'opacity', () => String((v as () => number)()));
          else el.style.opacity = String(v);
          break;
        case 'pseudo': {
          const [pseudo, spec] = v as ['hover' | 'focus' | 'active', StateStyleSpec];
          const pfx = pseudo === 'hover' ? '_hv' : pseudo === 'focus' ? '_fc' : '_ac';
          const add = (tag: string, decl: string) => {
            const cls = `${pfx}_${tag}`;
            injectRuntimeRule(cls, `.${cls}:${pseudo}{${decl}}`);
            el.classList.add(cls);
          };
          const fgColor = spec.fg ?? spec.color;
          if (spec.bg !== undefined) add(`bg_${tok(spec.bg)}`, `background:${spec.bg}`);
          if (fgColor !== undefined) add(`c_${tok(fgColor)}`, `color:${fgColor}`);
          if (spec.borderColor !== undefined)
            add(`bc_${tok(spec.borderColor)}`, `border-color:${spec.borderColor}`);
          if (spec.shadow !== undefined)
            add(`sd_${tok(spec.shadow)}`, `box-shadow:${spec.shadow}`);
          if (spec.opacity !== undefined)
            add(`op_${tok(String(spec.opacity))}`, `opacity:${spec.opacity}`);
          if (spec.scale !== undefined || spec.translateY !== undefined) {
            const pts: string[] = [];
            if (spec.scale !== undefined) pts.push(`scale(${spec.scale})`);
            if (spec.translateY !== undefined) pts.push(`translateY(${toCssSize(spec.translateY)})`);
            const tf = pts.join(' ');
            add(`tf_${tok(tf)}`, `transform:${tf}`);
          }
          break;
        }
        case 'bp': {
          const [bp, minW, spec] = v as [string, number, ResponsiveSpec];
          const add = (tag: string, decl: string) => {
            const cls = `_${bp}_${tag}`;
            injectRuntimeRule(cls, `@media(min-width:${minW}px){.${cls}{${decl}}}`);
            el.classList.add(cls);
          };
          if (spec.cols !== undefined) {
            const css =
              typeof spec.cols === 'number' ? `repeat(${spec.cols},minmax(0,1fr))` : spec.cols;
            add(`cols_${tok(String(spec.cols))}`, `grid-template-columns:${css}`);
          }
          if (spec.gap !== undefined) {
            const s = toCssSize(spec.gap);
            add(`g_${tok(s)}`, `gap:${s}`);
          }
          if (spec.pad !== undefined) {
            const s = toCssSize(spec.pad);
            add(`p_${tok(s)}`, `padding:${s}`);
          }
          if (spec.direction !== undefined) add(`dir_${spec.direction}`, `flex-direction:${spec.direction}`);
          if (spec.hide !== undefined)
            add(spec.hide ? 'hide' : 'show', `display:${spec.hide ? 'none' : 'flex'}`);
          break;
        }
        case 'dark': {
          const spec = v as StateStyleSpec;
          const add = (tag: string, decl: string) => {
            const cls = `_dk_${tag}`;
            injectRuntimeRule(cls, `[data-kanso-theme="dark"] .${cls}{${decl}}`);
            el.classList.add(cls);
          };
          const fgColor = spec.fg ?? spec.color;
          if (spec.bg !== undefined) add(`bg_${tok(spec.bg)}`, `background:${spec.bg}`);
          if (fgColor !== undefined) add(`c_${tok(fgColor)}`, `color:${fgColor}`);
          if (spec.borderColor !== undefined)
            add(`bc_${tok(spec.borderColor)}`, `border-color:${spec.borderColor}`);
          if (spec.shadow !== undefined)
            add(`sd_${tok(spec.shadow)}`, `box-shadow:${spec.shadow}`);
          if (spec.opacity !== undefined)
            add(`op_${tok(String(spec.opacity))}`, `opacity:${spec.opacity}`);
          break;
        }
        case 'animate':
          if (typeof v === 'function') _style(el, 'animation', v as () => string);
          else el.style.animation = v as string;
          break;
        case 'container':
          (el.style as unknown as Record<string, string>).containerType = 'inline-size';
          if (v) (el.style as unknown as Record<string, string>).containerName = v as string;
          break;
        case 'cq': {
          const [minW, spec] = v as [number, ResponsiveSpec];
          const add = (tag: string, decl: string) => {
            const cls = `_cq${minW}_${tag}`;
            injectRuntimeRule(cls, `@container (min-width:${minW}px){.${cls}{${decl}}}`);
            el.classList.add(cls);
          };
          if (spec.cols !== undefined) {
            const css =
              typeof spec.cols === 'number' ? `repeat(${spec.cols},minmax(0,1fr))` : spec.cols;
            add(`cols_${tok(String(spec.cols))}`, `grid-template-columns:${css}`);
          }
          if (spec.gap !== undefined) {
            const s = toCssSize(spec.gap);
            add(`g_${tok(s)}`, `gap:${s}`);
          }
          if (spec.pad !== undefined) {
            const s = toCssSize(spec.pad);
            add(`p_${tok(s)}`, `padding:${s}`);
          }
          if (spec.direction !== undefined) add(`dir_${spec.direction}`, `flex-direction:${spec.direction}`);
          if (spec.hide !== undefined)
            add(spec.hide ? 'hide' : 'show', `display:${spec.hide ? 'none' : 'flex'}`);
          break;
        }
        case 'use': {
          const [dir, rawOpt] = v as [DomDirective<HTMLElement, unknown>, unknown];
          const getter =
            rawOpt === undefined
              ? undefined
              : typeof rawOpt === 'function'
                ? (rawOpt as () => unknown)
                : () => rawOpt;
          _use(el, dir, getter);
          break;
        }
        case 'heading':
          el.classList.add(`k-h${v as number}`);
          break;
        case 'marginX':
          el.style.marginLeft = el.style.marginRight = v as string;
          break;
        case 'tabular':
          el.style.fontVariantNumeric = 'tabular-nums';
          break;
        case 'textDeco':
          el.style.textDecoration = v as string;
          break;
        case 'placeholder':
          el.setAttribute('placeholder', v as string);
          break;
        case 'type':
          el.setAttribute('type', v as string);
          break;
        case 'name':
          el.setAttribute('name', v as string);
          break;
        case 'rows':
          el.setAttribute('rows', String(v));
          break;
        case 'forId':
          el.setAttribute('for', v as string);
          break;
        case 'value':
          if (this._tag === 'select') {
            deferredValue = v as MaybeReactive<string>;
          } else if (typeof v === 'function') {
            _attr(el, 'value', v as () => string);
          } else {
            (el as HTMLInputElement).value = String(v);
          }
          break;
        case 'checked':
          if (typeof v === 'function') _attr(el, 'checked', v as () => boolean);
          else (el as HTMLInputElement).checked = Boolean(v);
          break;
        case 'disabled':
          if (typeof v === 'function') _attr(el, 'disabled', v as () => boolean);
          else (el as HTMLButtonElement).disabled = Boolean(v);
          break;
        case 'alt':
        case 'srcset':
        case 'sizes':
        case 'loading':
        case 'decoding': {
          const imgTarget = pictureImgEl ?? el;
          if (typeof v === 'function') _attr(imgTarget, m.kind, v as () => string);
          else imgTarget.setAttribute(m.kind, v as string);
          break;
        }
        case 'fit':
          el.style.objectFit = v as string;
          break;
        case 'aria': {
          const [name, val] = v as [string, MaybeReactive<string>];
          const attr = `aria-${name}`;
          if (typeof val === 'function') _attr(el, attr, val);
          else el.setAttribute(attr, val);
          break;
        }
        case 'id':
          el.id = v as string;
          break;
        case 'class':
          for (const c of (v as string).split(/\s+/)) {
            if (c) el.classList.add(c);
          }
          break;
        case 'css': {
          const styleObj = v as Record<string, MaybeReactive<string | number> | undefined>;
          for (const [prop, rawVal] of Object.entries(styleObj)) {
            if (rawVal === undefined) continue;
            if (typeof rawVal === 'function') {
              _style(el, prop, () => formatCssPropValue(prop, (rawVal as () => string | number)()));
            } else {
              const formatted = formatCssPropValue(prop, rawVal);
              if (prop.startsWith('--')) el.style.setProperty(prop, formatted);
              else (el.style as unknown as Record<string, string>)[prop] = formatted;
            }
          }
          break;
        }
        case 'onPress':
          _on(el, 'click', v as EventListener);
          break;
        case 'onInput':
          _input(el, v as (val: string, e: Event) => void);
          break;
        case 'onChange':
          _on(el, 'change', (e) => {
            const t = e.target as HTMLInputElement;
            (v as (val: string, chk: boolean, e: Event) => void)(t.value, Boolean(t.checked), e);
          });
          break;
        case 'onSubmit':
          _on(el, 'submit', (e) => {
            e.preventDefault();
            (v as (data: FormData, e: SubmitEvent) => void)(
              new FormData(e.currentTarget as HTMLFormElement),
              e as SubmitEvent
            );
          });
          break;
        case 'onKeyDown':
          _on(el, 'keydown', v as EventListener);
          break;
        case 'onDblClick':
          _on(el, 'dblclick', v as EventListener);
          break;
        case 'onBlur':
          _on(el, 'blur', v as EventListener);
          break;
        case 'onFocus':
          _on(el, 'focus', v as EventListener);
          break;
        case 'onMouseEnter':
          _on(el, 'mouseenter', v as EventListener);
          break;
        case 'onMouseLeave':
          _on(el, 'mouseleave', v as EventListener);
          break;
        case 'attr': {
          const [attrName, attrVal] = v as [string, MaybeReactive<string | number | boolean>];
          if (typeof attrVal === 'function') {
            _attr(el, attrName, attrVal);
          } else if (attrVal === true) {
            el.setAttribute(attrName, '');
          } else if (attrVal !== false && attrVal != null) {
            el.setAttribute(attrName, String(attrVal));
          }
          break;
        }
        case 'on': {
          const [evName, evFn] = v as [string, EventListener];
          _on(el, evName, evFn);
          break;
        }
        case 'ref':
          (v as (node: HTMLElement) => void)(el);
          break;
        case 'autofocus':
          if (v) {
            el.setAttribute('autofocus', '');
            queueMicrotask(() => el.focus?.());
          }
          break;
        case 'draggable':
          if (typeof v === 'function') {
            _attr(el, 'draggable', () => ((v as () => boolean)() ? 'true' : 'false'));
          } else {
            el.setAttribute('draggable', v ? 'true' : 'false');
          }
          break;
        case 'onDragStart':
          _on(el, 'dragstart', v as EventListener);
          break;
        case 'onDragEnd':
          _on(el, 'dragend', v as EventListener);
          break;
        case 'onDragOver':
          hasDragOver = true;
          _on(el, 'dragover', (e) => {
            e.preventDefault();
            (v as (ev: DragEvent) => void)(e as DragEvent);
          });
          break;
        case 'onDragLeave':
          _on(el, 'dragleave', v as EventListener);
          break;
        case 'onDrop':
          hasDrop = true;
          _on(el, 'drop', (e) => {
            e.preventDefault();
            (v as (ev: DragEvent) => void)(e as DragEvent);
          });
          break;
      }
    }

    if (hasDrop && !hasDragOver) {
      _on(el, 'dragover', (e) => e.preventDefault());
    }

    let childHydCursor: Node | null = adopting ? el.firstChild : null;
    for (const child of this._children) {
      if (child == null || child === false || child === true) continue;
      if (adopting) _setH(childHydCursor);
      let built: Node;
      if (child instanceof Node) built = child;
      else if (typeof child === 'object' && RENDER_SYMBOL in child) built = child[RENDER_SYMBOL]();
      else built = document.createTextNode(String(child));
      _setH(null);

      if (adopting && built === childHydCursor) {
        childHydCursor = childHydCursor.nextSibling;
      } else {
        if (adopting && childHydCursor) {
          el.replaceChild(built, childHydCursor);
          childHydCursor = built.nextSibling;
        } else {
          el.appendChild(built);
        }
      }
    }

    if (deferredValue !== undefined) {
      if (typeof deferredValue === 'function') _attr(el, 'value', deferredValue);
      else (el as HTMLSelectElement).value = String(deferredValue);
    }

    if (adopting) _setH(nextSiblingAfterSelf);
    return el;
  }
}

export interface ContainerFactory {
  (opts?: LayoutOptions, ...children: Renderable[]): ViewBuilder;
  (...children: Renderable[]): ViewBuilder;
}

function isLayoutOpts(v: unknown): v is LayoutOptions {
  return (
    typeof v === 'object' &&
    v !== null &&
    !(RENDER_SYMBOL in v) &&
    !(v instanceof Node) &&
    !Array.isArray(v)
  );
}

function createContainerFactory(tag: string, baseClass: string): ContainerFactory {
  return ((...args: unknown[]): ViewBuilder => {
    if (args.length === 0) return new ViewBuilder(tag, baseClass);
    const first = args[0];
    if (isLayoutOpts(first)) {
      const vb = new ViewBuilder(tag, baseClass, first);
      if (args.length > 1) vb.children(...(args.slice(1) as Renderable[]));
      return vb;
    }
    if (first === undefined) {
      const vb = new ViewBuilder(tag, baseClass);
      if (args.length > 1) vb.children(...(args.slice(1) as Renderable[]));
      return vb;
    }
    return new ViewBuilder(tag, baseClass).children(...(args as Renderable[]));
  }) as ContainerFactory;
}

export const Column: ContainerFactory = createContainerFactory('div', 'k-col');
export const Row: ContainerFactory = createContainerFactory('div', 'k-row');
export const Stack: ContainerFactory = createContainerFactory('div', 'k-stack');
export const Grid: ContainerFactory = createContainerFactory('div', 'k-grid');
export const Box: ContainerFactory = createContainerFactory('div', 'k-box');
export const Text = (content: MaybeReactive<string | number>): ViewBuilder =>
  new ViewBuilder('p', 'k-text', {}, content);
export const Badge = (content: MaybeReactive<string | number>): ViewBuilder =>
  new ViewBuilder('span', 'k-badge', {}, content);
export const Button = (label?: MaybeReactive<string | number>): ViewBuilder =>
  new ViewBuilder('button', 'k-btn', {}, label);
export const Input = (): ViewBuilder => new ViewBuilder('input', 'k-input');
export const Textarea = (): ViewBuilder => new ViewBuilder('textarea', 'k-textarea');
export const Select = (): ViewBuilder => new ViewBuilder('select', 'k-select');
export const Option = (
  value: MaybeReactive<string | number>,
  label: MaybeReactive<string | number>
): ViewBuilder =>
  new ViewBuilder('option', '', {}, label).value(
    typeof value === 'function' ? () => String(value()) : String(value)
  );
export const Checkbox = (): ViewBuilder =>
  new ViewBuilder('input', 'k-checkbox').type('checkbox');
export const Label = (content?: MaybeReactive<string | number>): ViewBuilder =>
  new ViewBuilder('label', 'k-label', {}, content);
export const Form: ContainerFactory = createContainerFactory('form', 'k-col');
export const Image = (src: MaybeReactive<string>): ViewBuilder =>
  new ViewBuilder('img', 'k-img', {}, undefined, src);
export const Picture = (src: MaybeReactive<string>, opts: PictureOptions = {}): ViewBuilder =>
  new ViewBuilder('picture', 'k-pic', {}, undefined, src, undefined, opts);
export const Svg = (markup: MaybeReactive<string>): ViewBuilder =>
  new ViewBuilder('span', 'k-svg', {}, undefined, undefined, markup);
export const Divider = (): ViewBuilder => new ViewBuilder('hr', 'k-hr');
export const Spacer = (): ViewBuilder => new ViewBuilder('div', 'k-box').grow();

/**
 * Conversational ("说话式") conditional rendering:
 * `When(item.isTmall, Badge('天猫'))` or `When(m.items.length > 0, ListBody, EmptyBody)`
 */
export function When(
  cond: unknown,
  thenView: Renderable | (() => Renderable),
  elseView?: Renderable | (() => Renderable)
): RenderableObject {
  return Match(
    () => Boolean(typeof cond === 'function' ? (cond as () => unknown)() : cond),
    {
      then: typeof thenView === 'function' ? (thenView as () => Renderable) : () => thenView,
      else:
        elseView === undefined
          ? undefined
          : typeof elseView === 'function'
            ? (elseView as () => Renderable)
            : () => elseView,
    }
  );
}

/**
 * Conversational ("说话式") keyed list loop:
 * `For(m.items, (item) => Row(Text(item.title)))` (auto-keys by `id` or `key`)
 * or `For(m.items, 'key', (item) => ...)`
 */
export function For<T>(
  items: T[] | (() => T[]),
  renderItem: (item: ReactiveItem<T>, index: () => number) => Renderable
): RenderableObject;
export function For<T>(
  items: T[] | (() => T[]),
  by: keyof T | ((item: T, index: number) => string | number),
  renderItem: (item: ReactiveItem<T>, index: () => number) => Renderable
): RenderableObject;
export function For<T>(
  items: T[] | (() => T[]),
  byOrRender:
    | keyof T
    | ((item: T, index: number) => string | number)
    | ((item: ReactiveItem<T>, index: () => number) => Renderable),
  maybeRender?: (item: ReactiveItem<T>, index: () => number) => Renderable
): RenderableObject {
  if (maybeRender) {
    const keyFn =
      typeof byOrRender === 'function'
        ? (byOrRender as (item: T, index: number) => string | number)
        : (it: T) => (it as Record<PropertyKey, string | number>)[byOrRender as PropertyKey];
    return List(items, keyFn, maybeRender);
  }
  return List(
    items,
    (it: T, i: number) => {
      if (it && typeof it === 'object') {
        const rec = it as Record<string, unknown>;
        if ('id' in rec && (typeof rec.id === 'string' || typeof rec.id === 'number')) return rec.id;
        if ('key' in rec && (typeof rec.key === 'string' || typeof rec.key === 'number')) return rec.key;
      }
      return typeof it === 'string' || typeof it === 'number' ? it : i;
    },
    byOrRender as (item: ReactiveItem<T>, index: () => number) => Renderable
  );
}
