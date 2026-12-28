import { unwrapTsExpr, type AstNode } from './bindings.js';
import type { StaticConstValue } from './core.js';

export type Constants = ReturnType<typeof createConstants>;

// Constant folding is scoped to one input program, including nested rewrites.
export function createConstants(
  values: Map<string, StaticConstValue>,
  shadowed: WeakSet<AstNode>,
  imported?: (name: string) => StaticConstValue | undefined
) {
  function lookupConstValue(node: AstNode | null | undefined): StaticConstValue | undefined {
    const n = unwrapTsExpr(node);
    if (!n) return undefined;
    if (n.type === 'Identifier') {
      if (shadowed.has(n)) return undefined;
      return values.get(n.name) ?? imported?.(n.name);
    }
    if (n.type === 'MemberExpression') {
      const parent = lookupConstValue(n.object);
      if (!parent || typeof parent !== 'object') return undefined;
      let propKey: string | null = null;
      if (!n.computed) {
        propKey = n.property?.name ?? null;
      } else {
        const kLit = getStaticLiteral(n.property);
        if (kLit.ok) propKey = String(kLit.value);
      }
      if (propKey !== null && Object.prototype.hasOwnProperty.call(parent, propKey)) {
        return parent[propKey];
      }
    }
    return undefined;
  }

  function getStaticLiteral(
    rawNode: AstNode | null | undefined
  ): { ok: true; value: string | number | boolean } | { ok: false } {
    const node = unwrapTsExpr(rawNode);
    if (!node) return { ok: false };
    if (node.type === 'StringLiteral' || node.type === 'Literal') {
      if (
        typeof node.value === 'string' ||
        typeof node.value === 'number' ||
        typeof node.value === 'boolean'
      ) {
        return { ok: true, value: node.value };
      }
    }
    if (node.type === 'NumericLiteral' || node.type === 'BooleanLiteral') {
      return { ok: true, value: node.value };
    }
    if (node.type === 'UnaryExpression' && node.operator === '-' && node.argument) {
      const inner = getStaticLiteral(node.argument);
      if (inner.ok && typeof inner.value === 'number') {
        return { ok: true, value: -inner.value };
      }
    }
    if (node.type === 'TemplateLiteral' && Array.isArray(node.quasis)) {
      const exprs: AstNode[] = node.expressions ?? [];
      let out = '';
      for (let i = 0; i < node.quasis.length; i++) {
        out += node.quasis[i].value?.cooked ?? node.quasis[i].value?.raw ?? '';
        if (i < exprs.length) {
          const sub = getStaticLiteral(exprs[i]);
          if (!sub.ok) return { ok: false };
          out += String(sub.value);
        }
      }
      return { ok: true, value: out };
    }
    const resolved = lookupConstValue(node);
    if (
      typeof resolved === 'string' ||
      typeof resolved === 'number' ||
      typeof resolved === 'boolean'
    ) {
      return { ok: true, value: resolved };
    }
    return { ok: false };
  }

  function parseStaticObject(rawNode: AstNode | undefined): Record<string, string | number | boolean> | null {
    const node = unwrapTsExpr(rawNode);
    if (!node) return null;
    if (node.type !== 'ObjectExpression') {
      const resolved = lookupConstValue(node);
      if (resolved && typeof resolved === 'object') {
        const out: Record<string, string | number | boolean> = {};
        for (const [k, v] of Object.entries(resolved)) {
          if (typeof v !== 'string' && typeof v !== 'number' && typeof v !== 'boolean') return null;
          out[k] = v;
        }
        return out;
      }
      return null;
    }
    const out: Record<string, string | number | boolean> = {};
    for (const prop of node.properties ?? []) {
      if (prop.type !== 'Property' || prop.computed) return null;
      const key = prop.key?.name ?? prop.key?.value;
      if (!key) return null;
      const lit = getStaticLiteral(prop.value);
      if (!lit.ok) return null;
      out[key] = lit.value;
    }
    return out;
  }

  function extractStaticConstNode(rawNode: AstNode | null | undefined): StaticConstValue | undefined {
    const node = unwrapTsExpr(rawNode);
    if (!node) return undefined;
    const lit = getStaticLiteral(node);
    if (lit.ok) return lit.value;
    if (node.type === 'Identifier' || node.type === 'MemberExpression') {
      return lookupConstValue(node);
    }
    if (node.type === 'ObjectExpression') {
      const out: Record<string, StaticConstValue> = {};
      let count = 0;
      for (const prop of node.properties ?? []) {
        // A spread, computed key or accessor can replace earlier fields.
        if (prop.type !== 'Property' || prop.computed || prop.kind !== 'init') return undefined;
        const key = prop.key?.name ?? prop.key?.value;
        if (!key || key === '__proto__') return undefined;
        const val = extractStaticConstNode(prop.value);
        if (val === undefined) return undefined;
        out[String(key)] = val;
        count++;
      }
      return count > 0 ? out : undefined;
    }
    return undefined;
  }

  return { getStaticLiteral, parseStaticObject, lookupConstValue, extractStaticConstNode };
}
