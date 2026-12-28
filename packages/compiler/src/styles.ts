import { unwrapTsExpr, type AstNode } from './bindings.js';
import type { Constants } from './constants.js';

export const UNITLESS_CSS_PROPS = new Set([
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

export function camelToKebabCss(prop: string): string {
  return prop.startsWith('--') ? prop : prop.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`);
}

export function formatStaticCssVal(prop: string, val: string | number | boolean): string {
  if (typeof val === 'number' && val !== 0 && !prop.startsWith('--') && !UNITLESS_CSS_PROPS.has(prop)) {
    return `${val}px`;
  }
  return String(val);
}

// Constant folding and emission must agree on the generated keyframe name.
export function staticKeyframes(args: AstNode[], constants: Constants) {
  const steps = unwrapTsExpr(args.length >= 2 ? args[1] : args[0]);
  if (steps?.type !== 'ObjectExpression') return null;
  let body = '';
  for (const stop of steps.properties ?? []) {
    if (stop.type !== 'Property' || stop.computed) return null;
    const key = stop.key?.name ?? stop.key?.value;
    const declarations = constants.parseStaticObject(stop.value);
    if (!key || !declarations) return null;
    body += `${key}{`;
    for (const [k, v] of Object.entries(declarations)) {
      body += `${camelToKebabCss(k)}:${formatStaticCssVal(k, v)};`;
    }
    body += '}';
  }
  if (!body) return null;
  const lit = args.length >= 2 && constants.getStaticLiteral(args[0]);
  let name = lit && lit.ok ? String(lit.value) : '';
  if (!name) {
    let h = 5381;
    for (let i = 0; i < body.length; i++) h = ((h << 5) + h) ^ body.charCodeAt(i);
    name = `kf_${(h >>> 0).toString(36)}`;
  }
  return { name, body };
}
