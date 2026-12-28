import { _host, createSignal } from './signal.js';

export type ThemeMode = 'dark' | 'light';

export interface ThemeTokens {
  bg?: string;
  surface?: string;
  panel?: string;
  subtle?: string;
  elevated?: string;
  border?: string;
  text?: string;
  muted?: string;
  primary?: string;
  primaryFg?: string;
  danger?: string;
  success?: string;
}

export interface ThemeConfig {
  dark?: ThemeTokens;
  light?: ThemeTokens;
}

const TOKEN_VAR_MAP: Record<keyof ThemeTokens, string> = {
  bg: '--k-bg',
  surface: '--k-surface',
  panel: '--k-panel',
  subtle: '--k-subtle',
  elevated: '--k-elevated',
  border: '--k-border',
  text: '--k-text',
  muted: '--k-muted',
  primary: '--k-primary',
  primaryFg: '--k-primary-fg',
  danger: '--k-danger',
  success: '--k-success',
};

const clientMode = createSignal<ThemeMode>('dark');
const themes = new WeakMap<Document, typeof clientMode>();
function themeSignal() {
  const { document } = _host();
  if (!document || document === globalThis.document) return clientMode;
  let current = themes.get(document);
  if (!current) themes.set(document, current = createSignal<ThemeMode>('dark'));
  return current;
}

export function getTheme(): ThemeMode {
  return themeSignal()();
}

export function setTheme(mode: ThemeMode): void {
  themeSignal().set(mode);
  const { document } = _host();
  if (typeof document !== 'undefined') {
    document.documentElement.dataset.kansoTheme = mode;
  }
}

export function toggleTheme(): ThemeMode {
  const next: ThemeMode = themeSignal()() === 'dark' ? 'light' : 'dark';
  setTheme(next);
  return next;
}

function tokensToBlock(selector: string, tokens?: ThemeTokens): string {
  if (!tokens) return '';
  let decls = '';
  for (const [k, v] of Object.entries(tokens)) {
    const cssVar = TOKEN_VAR_MAP[k as keyof ThemeTokens];
    if (cssVar && v) decls += `${cssVar}:${v};`;
  }
  return decls ? `${selector}{${decls}}\n` : '';
}

export function defineTheme(config: ThemeConfig): string {
  const css =
    tokensToBlock(':root,[data-kanso-theme="dark"]', config.dark) +
    tokensToBlock('[data-kanso-theme="light"]', config.light);

  const { document } = _host();
  if (typeof document !== 'undefined' && css) {
    let el = document.head.querySelector?.('style[data-kanso-theme]') as HTMLStyleElement | null;
    if (!el) {
      el = document.createElement('style');
      el.setAttribute('data-kanso-theme', 'true');
      document.head.appendChild(el);
    }
    el.textContent = css;
  }
  return css;
}
