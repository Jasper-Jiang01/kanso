// Shared design tokens used by both the uncompiled runtime fallback
// and mirrored by @kanso/compiler atomic CSS extraction.

export type SurfaceToken = 'card' | 'panel' | 'subtle' | 'elevated';
export type ToneToken = 'default' | 'muted' | 'primary' | 'danger' | 'success';
export type VariantToken = 'primary' | 'secondary' | 'ghost' | 'danger';
export type AlignToken = 'start' | 'center' | 'end' | 'stretch';
export type JustifyToken = 'start' | 'center' | 'end' | 'between';

export const BASE_CSS = `:root{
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
body{margin:0;background:var(--k-bg);color:var(--k-text);font-family:var(--k-font);line-height:1.5;-webkit-font-smoothing:antialiased}
.k-col{display:flex;flex-direction:column}
.k-row{display:flex;flex-direction:row}
.k-stack{display:grid;place-items:stretch}
.k-stack>*{grid-area:1/1}
.k-grid{display:grid}
.k-box{display:block}
.k-text{margin:0}
.k-badge{display:inline-flex;align-items:center;padding:2px 8px;border-radius:999px;font-size:12px;font-weight:600;border:1px solid var(--k-border);background:var(--k-subtle);color:var(--k-text);white-space:nowrap}
.k-btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;padding:7px 14px;border-radius:8px;font:inherit;font-size:13px;font-weight:600;cursor:pointer;border:1px solid var(--k-border);background:var(--k-subtle);color:var(--k-text);transition:opacity .12s,transform .08s,border-color .12s}
.k-btn:hover:not(:disabled){border-color:var(--k-primary);opacity:.92}
.k-btn:active:not(:disabled){transform:translateY(1px)}
.k-btn:disabled{opacity:.45;cursor:not-allowed}
.k-input,.k-textarea,.k-select{padding:7px 12px;border-radius:8px;border:1px solid var(--k-border);background:var(--k-panel);color:var(--k-text);font:inherit;font-size:13px;outline:none}
.k-textarea{resize:vertical;min-height:68px}
.k-input:focus,.k-textarea:focus,.k-select:focus{border-color:var(--k-primary)}
.k-checkbox{width:16px;height:16px;accent-color:var(--k-primary);cursor:pointer;margin:0}
.k-label{display:inline-flex;align-items:center;gap:8px;font-size:13px;cursor:pointer}
.k-hr{border:none;border-top:1px solid var(--k-border);margin:0;width:100%}
.k-img{display:block;object-fit:cover}
:where(.k-pic){display:block;line-height:0;object-fit:cover}
.k-pic>img{display:block;width:100%;height:100%;object-fit:inherit;border-radius:inherit}
:where(.k-svg){display:inline-flex;align-items:center;justify-content:center;line-height:0;flex-shrink:0}
:where(.k-unstyled){display:inline-flex;align-items:center;justify-content:center;background:transparent;border:none;padding:0;margin:0;color:inherit;font:inherit;cursor:pointer;outline:none;appearance:none}
.k-s-card{background:var(--k-surface);border:1px solid var(--k-border);border-radius:14px}
.k-s-panel{background:var(--k-panel);border:1px solid var(--k-border);border-radius:10px}
.k-s-subtle{background:var(--k-subtle);border-radius:8px}
.k-s-elevated{background:var(--k-elevated);border:1px solid var(--k-border);border-radius:12px;box-shadow:0 8px 24px rgba(0,0,0,.35)}
.k-t-default{color:var(--k-text)}
.k-t-muted{color:var(--k-muted)}
.k-t-primary{color:var(--k-primary)}
.k-t-danger{color:var(--k-danger)}
.k-t-success{color:var(--k-success)}
.k-v-primary{background:var(--k-primary);color:var(--k-primary-fg);border-color:transparent}
.k-v-secondary{background:var(--k-subtle);color:var(--k-text);border-color:var(--k-border)}
.k-v-ghost{background:transparent;color:var(--k-text);border-color:transparent}
.k-v-danger{background:rgba(248,81,73,.14);color:var(--k-danger);border-color:rgba(248,81,73,.35)}
.k-bold{font-weight:700}
.k-mono{font-family:var(--k-mono)}
.k-h1{font-size:28px;font-weight:800;letter-spacing:-.025em;line-height:1.15}
.k-h2{font-size:16px;font-weight:700;letter-spacing:-.01em;line-height:1.25}
.k-h3{font-size:14px;font-weight:600;line-height:1.3}
.k-al-start{align-items:flex-start}
.k-al-center{align-items:center}
.k-al-end{align-items:flex-end}
.k-al-stretch{align-items:stretch}
.k-ju-start{justify-content:flex-start}
.k-ju-center{justify-content:center}
.k-ju-end{justify-content:flex-end}
.k-ju-between{justify-content:space-between}
.k-wrap{flex-wrap:wrap}
.k-grow{flex:1 1 0%;min-width:0}
.k-round-full{border-radius:999px}
.k-dialog{border:1px solid var(--k-border);border-radius:14px;background:var(--k-surface);color:var(--k-text);padding:20px;max-width:460px;width:calc(100% - 32px);box-shadow:0 16px 48px rgba(0,0,0,.45)}
.k-dialog::backdrop{background:rgba(0,0,0,.55);backdrop-filter:blur(2px)}
.k-popover{border:1px solid var(--k-border);border-radius:10px;background:var(--k-elevated);color:var(--k-text);padding:12px;box-shadow:0 10px 30px rgba(0,0,0,.35);margin:8px auto}
`;

export function toCssSize(v: number | string): string {
  return typeof v === 'number' ? `${v}px` : v;
}
