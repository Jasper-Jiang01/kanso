import { createSignal } from './signal.js';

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

const modeSig = createSignal<ThemeMode>('dark');

export function getTheme(): ThemeMode {
  return modeSig();
}

export function setTheme(mode: ThemeMode): void {
  modeSig.set(mode);
  if (typeof document !== 'undefined') {
    document.documentElement.dataset.kansoTheme = mode;
  }
}

export function toggleTheme(): ThemeMode {
  const next: ThemeMode = modeSig() === 'dark' ? 'light' : 'dark';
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

  if (typeof document !== 'undefined' && css) {
    let el = document.head.querySelector('style[data-kanso-theme]') as HTMLStyleElement | null;
    if (!el) {
      el = document.createElement('style');
      el.dataset.kansoTheme = 'true';
      document.head.appendChild(el);
    }
    el.textContent = css;
  }
  return css;
}
