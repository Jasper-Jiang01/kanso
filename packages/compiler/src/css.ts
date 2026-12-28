export const BASE_ATOMIC_CSS = `:root{
--k-bg:#0d1117;
--k-surface:#161b22;
--k-panel:#12171f;
--k-subtle:#1c232d;
--k-elevated:#1f2733;
--k-border:#2d3643;
--k-text:#e6edf3;
--k-muted:#8b949e;
--k-primary:#58a6ff;
--k-primary-fg:#08121f;
--k-danger:#f85149;
--k-success:#3fb950;
--k-font:ui-sans-serif,system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;
--k-mono:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;
}
[data-kanso-theme="light"]{
--k-bg:#f6f8fa;
--k-surface:#ffffff;
--k-panel:#f0f3f6;
--k-subtle:#eaeef2;
--k-elevated:#ffffff;
--k-border:#d0d7de;
--k-text:#1f2328;
--k-muted:#656d76;
--k-primary:#0969da;
--k-primary-fg:#ffffff;
--k-danger:#cf222e;
--k-success:#1a7f37;
}
*,*::before,*::after{box-sizing:border-box}
body{margin:0;background:var(--k-bg);color:var(--k-text);font-family:var(--k-font);line-height:1.5;-webkit-font-smoothing:antialiased;transition:background-color .15s,color .15s}
.k-btn:hover:not(:disabled){border-color:var(--k-primary);opacity:.92}
.k-btn:active:not(:disabled){transform:translateY(1px)}
.k-btn:disabled{opacity:.45;cursor:not-allowed}
.k-v-primary{background:var(--k-primary);color:var(--k-primary-fg);border-color:transparent}
.k-input:focus,.k-textarea:focus,.k-select:focus{border-color:var(--k-primary)}
.k-stack>*{grid-area:1/1}
._pic>img{display:block;width:100%;height:100%;object-fit:inherit;border-radius:inherit}
.k-dialog{border:1px solid var(--k-border);border-radius:14px;background:var(--k-surface);color:var(--k-text);padding:20px;max-width:460px;width:calc(100% - 32px);box-shadow:0 16px 48px rgba(0,0,0,.45)}
.k-dialog::backdrop{background:rgba(0,0,0,.55);backdrop-filter:blur(2px)}
.k-popover{border:1px solid var(--k-border);border-radius:10px;background:var(--k-elevated);color:var(--k-text);padding:12px;box-shadow:0 10px 30px rgba(0,0,0,.35);margin:8px auto}
`;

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

export const BREAKPOINTS: Record<'sm' | 'md' | 'lg', number> = {
  sm: 640,
  md: 768,
  lg: 1024,
};

function sanitizeToken(val: string): string {
  return val
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '');
}

function toCssSize(v: number | string): string {
  return typeof v === 'number' ? `${v}px` : v;
}

const BASE_PRIMITIVE_CLASSES = new Set([
  '_col', '_row', '_stack', '_grid', '_box', '_text', '_badge', '_btn',
  '_input', '_textarea', '_select', '_checkbox', '_label', '_hr', '_img',
  '_pic', '_svg', '_unstyled',
]);

const PRESERVED_CLASSES = new Set([
  ...BASE_PRIMITIVE_CLASSES,
  '_v_primary', '_v_secondary', '_v_ghost', '_v_danger', 'k-group',
]);

export function formatAtomicRule(cls: string, body: string): string {
  if (
    body.startsWith('@') ||
    body.startsWith('.') ||
    body.startsWith('[') ||
    body.startsWith(':where(')
  ) {
    return `${body}\n`;
  }
  if (BASE_PRIMITIVE_CLASSES.has(cls)) {
    return `:where(.${cls}){${body}}\n`;
  }
  return `.${cls}{${body}}\n`;
}

const STATIC_RULES: Record<string, string> = {
  _col: 'display:flex;flex-direction:column',
  _row: 'display:flex;flex-direction:row',
  _stack: 'display:grid;place-items:stretch',
  _grid: 'display:grid',
  _box: 'display:block',
  _text: 'margin:0',
  _badge:
    'display:inline-flex;align-items:center;padding:2px 8px;border-radius:999px;font-size:12px;font-weight:600;border:1px solid var(--k-border);background:var(--k-subtle);color:var(--k-text);white-space:nowrap',
  _btn:
    'display:inline-flex;align-items:center;justify-content:center;gap:6px;padding:7px 14px;border-radius:8px;font:inherit;font-size:13px;font-weight:600;cursor:pointer;border:1px solid var(--k-border);background:var(--k-subtle);color:var(--k-text);transition:opacity .12s,transform .08s,border-color .12s,background-color .12s',
  _input:
    'padding:7px 12px;border-radius:8px;border:1px solid var(--k-border);background:var(--k-panel);color:var(--k-text);font:inherit;font-size:13px;outline:none',
  _textarea:
    'padding:7px 12px;border-radius:8px;border:1px solid var(--k-border);background:var(--k-panel);color:var(--k-text);font:inherit;font-size:13px;outline:none;resize:vertical;min-height:68px',
  _select:
    'padding:7px 12px;border-radius:8px;border:1px solid var(--k-border);background:var(--k-panel);color:var(--k-text);font:inherit;font-size:13px;outline:none',
  _checkbox: 'width:16px;height:16px;accent-color:var(--k-primary);cursor:pointer;margin:0',
  _label: 'display:inline-flex;align-items:center;gap:8px;font-size:13px;cursor:pointer',
  _hr: 'border:none;border-top:1px solid var(--k-border);margin:0;width:100%',
  _img: 'display:block;object-fit:cover',
  _pic: 'display:block;line-height:0;object-fit:cover',
  _svg: 'display:inline-flex;align-items:center;justify-content:center;line-height:0;flex-shrink:0',
  _unstyled:
    'display:inline-flex;align-items:center;justify-content:center;background:transparent;border:none;padding:0;margin:0;color:inherit;font:inherit;cursor:pointer;outline:none;appearance:none',
  _s_card: 'background:var(--k-surface);border:1px solid var(--k-border);border-radius:14px',
  _s_panel: 'background:var(--k-panel);border:1px solid var(--k-border);border-radius:10px',
  _s_subtle: 'background:var(--k-subtle);border-radius:8px',
  _s_elevated:
    'background:var(--k-elevated);border:1px solid var(--k-border);border-radius:12px;box-shadow:0 8px 24px rgba(0,0,0,.35)',
  _t_default: 'color:var(--k-text)',
  _t_muted: 'color:var(--k-muted)',
  _t_primary: 'color:var(--k-primary)',
  _t_danger: 'color:var(--k-danger)',
  _t_success: 'color:var(--k-success)',
  _v_primary: 'background:var(--k-primary);color:var(--k-primary-fg);border-color:transparent',
  _v_secondary: 'background:var(--k-subtle);color:var(--k-text);border-color:var(--k-border)',
  _v_ghost: 'background:transparent;color:var(--k-text);border-color:transparent',
  _v_danger: 'background:rgba(248,81,73,.14);color:var(--k-danger);border-color:rgba(248,81,73,.35)',
  _fw7: 'font-weight:700',
  _mono: 'font-family:var(--k-mono)',
  _h1: 'font-size:28px;font-weight:800;letter-spacing:-.025em;line-height:1.15',
  _h2: 'font-size:16px;font-weight:700;letter-spacing:-.01em;line-height:1.25',
  _h3: 'font-size:14px;font-weight:600;line-height:1.3',
  _al_start: 'align-items:flex-start',
  _al_center: 'align-items:center',
  _al_end: 'align-items:flex-end',
  _al_stretch: 'align-items:stretch',
  _ju_start: 'justify-content:flex-start',
  _ju_center: 'justify-content:center',
  _ju_end: 'justify-content:flex-end',
  _ju_between: 'justify-content:space-between',
  _wrap: 'flex-wrap:wrap',
  _grow: 'flex:1 1 0%;min-width:0',
  _rf: 'border-radius:999px',
  _mxa: 'margin-left:auto;margin-right:auto',
  _ovy: 'overflow-y:auto',
  _ovh: 'overflow:hidden',
  _ptr: 'cursor:pointer;user-select:none',
  _tnum: 'font-variant-numeric:tabular-nums',
  _strike: 'text-decoration:line-through',
  _uline: 'text-decoration:underline',
};

export class AtomicCssSheet {
  private rules = new Map<string, string>();
  private hashMap = new Map<string, string>();
  private hashSeq = 0;
  private minify = false;

  constructor(opts?: { minify?: boolean }) {
    if (opts?.minify) this.minify = true;
  }

  setMinify(enabled: boolean): void {
    this.minify = enabled;
  }

  clear(): void {
    this.rules.clear();
    this.hashMap.clear();
    this.hashSeq = 0;
  }

  private resolveClass(logicalName: string): string {
    if (!this.minify || PRESERVED_CLASSES.has(logicalName) || logicalName.startsWith('@')) {
      return logicalName;
    }
    let short = this.hashMap.get(logicalName);
    if (!short) {
      short = `_k${(this.hashSeq++).toString(36)}`;
      this.hashMap.set(logicalName, short);
    }
    return short;
  }

  addRaw(className: string, body: string): string {
    const cls = this.resolveClass(className);
    if (!this.rules.has(cls)) {
      this.rules.set(cls, body);
    }
    return cls;
  }

  addKeyframes(name: string, framesBody: string): string {
    const ruleKey = `@kf:${name}`;
    if (!this.rules.has(ruleKey)) {
      this.rules.set(ruleKey, `@keyframes ${name}{${framesBody}}`);
    }
    return name;
  }

  addStatic(className: string): string {
    const body = STATIC_RULES[className];
    if (body) return this.addRaw(className, body);
    return className;
  }

  gap(v: number | string): string {
    const s = toCssSize(v);
    return this.addRaw(`_g_${sanitizeToken(s)}`, `gap:${s}`);
  }
  pad(v: number | string): string {
    const s = toCssSize(v);
    return this.addRaw(`_p_${sanitizeToken(s)}`, `padding:${s}`);
  }
  padX(v: number | string): string {
    const s = toCssSize(v);
    return this.addRaw(`_px_${sanitizeToken(s)}`, `padding-left:${s};padding-right:${s}`);
  }
  padY(v: number | string): string {
    const s = toCssSize(v);
    return this.addRaw(`_py_${sanitizeToken(s)}`, `padding-top:${s};padding-bottom:${s}`);
  }
  width(v: number | string): string {
    const s = toCssSize(v);
    return this.addRaw(`_w_${sanitizeToken(s)}`, `width:${s}`);
  }
  height(v: number | string): string {
    const s = toCssSize(v);
    return this.addRaw(`_h_${sanitizeToken(s)}`, `height:${s}`);
  }
  maxWidth(v: number | string): string {
    const s = toCssSize(v);
    return this.addRaw(`_mw_${sanitizeToken(s)}`, `max-width:${s}`);
  }
  maxHeight(v: number | string): string {
    const s = toCssSize(v);
    return this.addRaw(`_mh_${sanitizeToken(s)}`, `max-height:${s}`);
  }
  size(v: number | string): string {
    const s = toCssSize(v);
    return this.addRaw(`_sz_${sanitizeToken(s)}`, `width:${s};height:${s}`);
  }
  cols(v: number | string): string {
    const css = typeof v === 'number' ? `repeat(${v},minmax(0,1fr))` : v;
    return this.addRaw(`_cols_${sanitizeToken(String(v))}`, `grid-template-columns:${css}`);
  }
  bg(v: string): string {
    return this.addRaw(`_bg_${sanitizeToken(v)}`, `background:${v}`);
  }
  color(v: string): string {
    return this.addRaw(`_c_${sanitizeToken(v)}`, `color:${v}`);
  }
  radius(v: number | string): string {
    const s = toCssSize(v);
    return this.addRaw(`_r_${sanitizeToken(s)}`, `border-radius:${s}`);
  }
  border(v: string): string {
    return this.addRaw(`_bd_${sanitizeToken(v)}`, `border:${v}`);
  }
  font(v: number | string): string {
    const s = toCssSize(v);
    return this.addRaw(`_fs_${sanitizeToken(s)}`, `font-size:${s}`);
  }
  opacity(v: number): string {
    return this.addRaw(`_op_${sanitizeToken(String(v))}`, `opacity:${v}`);
  }
  shrink(v: number): string {
    return this.addRaw(`_sh_${sanitizeToken(String(v))}`, `flex-shrink:${v}`);
  }
  clamp(lines: number): string {
    return this.addRaw(
      `_cl_${lines}`,
      `display:-webkit-box;-webkit-line-clamp:${lines};-webkit-box-orient:vertical;overflow:hidden`
    );
  }
  sticky(top: number | string): string {
    const s = toCssSize(top);
    return this.addRaw(`_stk_${sanitizeToken(s)}`, `position:sticky;top:${s};z-index:40`);
  }
  shadow(v: string): string {
    return this.addRaw(`_sd_${sanitizeToken(v)}`, `box-shadow:${v}`);
  }
  transition(v: string): string {
    return this.addRaw(`_tr_${sanitizeToken(v)}`, `transition:${v}`);
  }
  fit(v: string): string {
    return this.addRaw(`_fit_${sanitizeToken(v)}`, `object-fit:${v}`);
  }
  customCss(kebabProp: string, val: string): string {
    return this.addRaw(
      `_cs_${sanitizeToken(kebabProp)}_${sanitizeToken(val)}`,
      `${kebabProp}:${val}`
    );
  }
  animate(v: string): string {
    return this.addRaw(`_an_${sanitizeToken(v)}`, `animation:${v}`);
  }
  container(name?: string): string {
    const tag = name ? `_ct_${sanitizeToken(name)}` : '_ct_inline';
    const decl = name
      ? `container-type:inline-size;container-name:${name}`
      : 'container-type:inline-size';
    return this.addRaw(tag, decl);
  }

  pseudoState(pseudo: 'hover' | 'focus' | 'active', spec: StateStyleSpec): string[] {
    const prefix = pseudo === 'hover' ? '_hv' : pseudo === 'focus' ? '_fc' : '_ac';
    const out: string[] = [];
    const add = (tag: string, decl: string) => {
      const cls = this.resolveClass(`${prefix}_${tag}`);
      this.addRaw(cls, `.${cls}:${pseudo}{${decl}}`);
      out.push(cls);
    };
    const fgColor = spec.fg ?? spec.color;
    if (spec.bg !== undefined) add(`bg_${sanitizeToken(spec.bg)}`, `background:${spec.bg}`);
    if (fgColor !== undefined) add(`c_${sanitizeToken(fgColor)}`, `color:${fgColor}`);
    if (spec.borderColor !== undefined)
      add(`bc_${sanitizeToken(spec.borderColor)}`, `border-color:${spec.borderColor}`);
    if (spec.shadow !== undefined)
      add(`sd_${sanitizeToken(spec.shadow)}`, `box-shadow:${spec.shadow}`);
    if (spec.opacity !== undefined)
      add(`op_${sanitizeToken(String(spec.opacity))}`, `opacity:${spec.opacity}`);
    if (spec.scale !== undefined || spec.translateY !== undefined) {
      const parts: string[] = [];
      if (spec.scale !== undefined) parts.push(`scale(${spec.scale})`);
      if (spec.translateY !== undefined) parts.push(`translateY(${toCssSize(spec.translateY)})`);
      const tf = parts.join(' ');
      add(`tf_${sanitizeToken(tf)}`, `transform:${tf}`);
    }
    return out;
  }

  darkState(spec: StateStyleSpec): string[] {
    const out: string[] = [];
    const add = (tag: string, decl: string) => {
      const cls = this.resolveClass(`_dk_${tag}`);
      this.addRaw(cls, `[data-kanso-theme="dark"] .${cls}{${decl}}`);
      out.push(cls);
    };
    const fgColor = spec.fg ?? spec.color;
    if (spec.bg !== undefined) add(`bg_${sanitizeToken(spec.bg)}`, `background:${spec.bg}`);
    if (fgColor !== undefined) add(`c_${sanitizeToken(fgColor)}`, `color:${fgColor}`);
    if (spec.borderColor !== undefined)
      add(`bc_${sanitizeToken(spec.borderColor)}`, `border-color:${spec.borderColor}`);
    if (spec.shadow !== undefined)
      add(`sd_${sanitizeToken(spec.shadow)}`, `box-shadow:${spec.shadow}`);
    if (spec.opacity !== undefined)
      add(`op_${sanitizeToken(String(spec.opacity))}`, `opacity:${spec.opacity}`);
    if (spec.scale !== undefined || spec.translateY !== undefined) {
      const parts: string[] = [];
      if (spec.scale !== undefined) parts.push(`scale(${spec.scale})`);
      if (spec.translateY !== undefined) parts.push(`translateY(${toCssSize(spec.translateY)})`);
      const tf = parts.join(' ');
      add(`tf_${sanitizeToken(tf)}`, `transform:${tf}`);
    }
    return out;
  }

  groupHoverState(spec: StateStyleSpec): string[] {
    const out: string[] = [];
    const add = (tag: string, decl: string) => {
      const cls = this.resolveClass(`_gh_${tag}`);
      this.addRaw(cls, `.k-group:hover .${cls}{${decl}}`);
      out.push(cls);
    };
    const fgColor = spec.fg ?? spec.color;
    if (spec.bg !== undefined) add(`bg_${sanitizeToken(spec.bg)}`, `background:${spec.bg}`);
    if (fgColor !== undefined) add(`c_${sanitizeToken(fgColor)}`, `color:${fgColor}`);
    if (spec.borderColor !== undefined)
      add(`bc_${sanitizeToken(spec.borderColor)}`, `border-color:${spec.borderColor}`);
    if (spec.shadow !== undefined)
      add(`sd_${sanitizeToken(spec.shadow)}`, `box-shadow:${spec.shadow}`);
    if (spec.opacity !== undefined)
      add(`op_${sanitizeToken(String(spec.opacity))}`, `opacity:${spec.opacity}`);
    if (spec.scale !== undefined || spec.translateY !== undefined) {
      const parts: string[] = [];
      if (spec.scale !== undefined) parts.push(`scale(${spec.scale})`);
      if (spec.translateY !== undefined) parts.push(`translateY(${toCssSize(spec.translateY)})`);
      const tf = parts.join(' ');
      add(`tf_${sanitizeToken(tf)}`, `transform:${tf}`);
    }
    return out;
  }

  responsive(bp: 'sm' | 'md' | 'lg', spec: ResponsiveSpec): string[] {
    const minW = BREAKPOINTS[bp];
    const out: string[] = [];
    const add = (tag: string, decl: string) => {
      const cls = this.resolveClass(`_${bp}_${tag}`);
      this.addRaw(cls, `@media(min-width:${minW}px){.${cls}{${decl}}}`);
      out.push(cls);
    };
    if (spec.cols !== undefined) {
      const css = typeof spec.cols === 'number' ? `repeat(${spec.cols},minmax(0,1fr))` : spec.cols;
      add(`cols_${sanitizeToken(String(spec.cols))}`, `grid-template-columns:${css}`);
    }
    if (spec.gap !== undefined) {
      const s = toCssSize(spec.gap);
      add(`g_${sanitizeToken(s)}`, `gap:${s}`);
    }
    if (spec.pad !== undefined) {
      const s = toCssSize(spec.pad);
      add(`p_${sanitizeToken(s)}`, `padding:${s}`);
    }
    if (spec.direction !== undefined) {
      add(`dir_${spec.direction}`, `flex-direction:${spec.direction}`);
    }
    if (spec.hide !== undefined) {
      add(spec.hide ? 'hide' : 'show', `display:${spec.hide ? 'none' : 'flex'}`);
    }
    return out;
  }

  containerQuery(minW: number, spec: ResponsiveSpec): string[] {
    const out: string[] = [];
    const add = (tag: string, decl: string) => {
      const cls = this.resolveClass(`_cq${minW}_${tag}`);
      this.addRaw(cls, `@container (min-width:${minW}px){.${cls}{${decl}}}`);
      out.push(cls);
    };
    if (spec.cols !== undefined) {
      const css = typeof spec.cols === 'number' ? `repeat(${spec.cols},minmax(0,1fr))` : spec.cols;
      add(`cols_${sanitizeToken(String(spec.cols))}`, `grid-template-columns:${css}`);
    }
    if (spec.gap !== undefined) {
      const s = toCssSize(spec.gap);
      add(`g_${sanitizeToken(s)}`, `gap:${s}`);
    }
    if (spec.pad !== undefined) {
      const s = toCssSize(spec.pad);
      add(`p_${sanitizeToken(s)}`, `padding:${s}`);
    }
    if (spec.direction !== undefined) {
      add(`dir_${spec.direction}`, `flex-direction:${spec.direction}`);
    }
    if (spec.hide !== undefined) {
      add(spec.hide ? 'hide' : 'show', `display:${spec.hide ? 'none' : 'flex'}`);
    }
    return out;
  }

  get sizeCount(): number {
    return this.rules.size;
  }

  entries(): IterableIterator<[string, string]> {
    return this.rules.entries();
  }

  toCss(): string {
    let out = '';
    for (const [cls, body] of this.rules) {
      out += formatAtomicRule(cls, body);
    }
    return out;
  }
}
