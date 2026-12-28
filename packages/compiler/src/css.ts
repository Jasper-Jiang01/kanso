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
*,*::before,*::after{box-sizing:border-box}
body{margin:0;background:var(--k-bg);color:var(--k-text);font-family:var(--k-font);line-height:1.5;-webkit-font-smoothing:antialiased}
.k-btn:hover:not(:disabled){border-color:var(--k-primary);opacity:.92}
.k-btn:active:not(:disabled){transform:translateY(1px)}
.k-btn:disabled{opacity:.45;cursor:not-allowed}
.k-input:focus{border-color:var(--k-primary)}
.k-stack>*{grid-area:1/1}
`;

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
    'display:inline-flex;align-items:center;justify-content:center;gap:6px;padding:7px 14px;border-radius:8px;font:inherit;font-size:13px;font-weight:600;cursor:pointer;border:1px solid var(--k-border);background:var(--k-subtle);color:var(--k-text);transition:opacity .12s,transform .08s,border-color .12s',
  _input:
    'padding:7px 12px;border-radius:8px;border:1px solid var(--k-border);background:var(--k-panel);color:var(--k-text);font:inherit;font-size:13px;outline:none',
  _hr: 'border:none;border-top:1px solid var(--k-border);margin:0;width:100%',
  _img: 'display:block;object-fit:cover',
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
  _tnum: 'font-variant-numeric:tabular-nums',
};

export class AtomicCssSheet {
  private rules = new Map<string, string>();

  addRaw(className: string, body: string): string {
    if (!this.rules.has(className)) {
      this.rules.set(className, body);
    }
    return className;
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

  get sizeCount(): number {
    return this.rules.size;
  }

  entries(): IterableIterator<[string, string]> {
    return this.rules.entries();
  }

  toCss(): string {
    let out = '';
    for (const [cls, body] of this.rules) {
      out += `.${cls}{${body}}\n`;
    }
    return out;
  }
}
