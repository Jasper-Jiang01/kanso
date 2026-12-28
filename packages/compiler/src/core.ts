import MagicString, { type SourceMap } from 'magic-string';
import { AtomicCssSheet, type ResponsiveSpec, type StateStyleSpec } from './css.js';

export type AstParserFn = (
  id: string,
  code: string
) => { program: unknown; errors: unknown[] };

export interface CompileStats {
  templatesExtracted: number;
  staticNodesEvaporated: number;
  dynamicSlotsBound: number;
  atomicRulesGenerated: number;
}

export interface CompileWarning {
  message: string;
  line: number;
  column: number;
}

export interface CompileResult {
  code: string;
  map: SourceMap | null;
  css: string;
  rules: Array<[string, string]>;
  stats: CompileStats;
  warnings: CompileWarning[];
  topLevelModels: string[];
  transformed: boolean;
}

interface AstNode {
  type: string;
  start: number;
  end: number;
  [key: string]: any;
}

export type StaticConstValue =
  | string
  | number
  | boolean
  | { readonly [key: string]: StaticConstValue };

interface PrimitiveMeta {
  tag: string;
  baseClass?: string;
  extraClass?: string;
  defaultType?: string;
  void?: boolean;
  hasTextArg?: boolean;
  hasSrcArg?: boolean;
  isOption?: boolean;
  isSvg?: boolean;
  isPicture?: boolean;
}

const PRIMITIVE_META: Record<string, PrimitiveMeta> = {
  Column: { tag: 'div', baseClass: '_col' },
  Row: { tag: 'div', baseClass: '_row' },
  Stack: { tag: 'div', baseClass: '_stack', extraClass: 'k-stack' },
  Grid: { tag: 'div', baseClass: '_grid' },
  Box: { tag: 'div', baseClass: '_box' },
  Form: { tag: 'form', baseClass: '_col' },
  Text: { tag: 'p', baseClass: '_text', hasTextArg: true },
  Label: { tag: 'label', baseClass: '_label', hasTextArg: true },
  Badge: { tag: 'span', baseClass: '_badge', hasTextArg: true },
  Button: { tag: 'button', baseClass: '_btn', extraClass: 'k-btn', defaultType: 'button', hasTextArg: true },
  Input: { tag: 'input', baseClass: '_input', extraClass: 'k-input', void: true },
  Textarea: { tag: 'textarea', baseClass: '_textarea', extraClass: 'k-textarea' },
  Select: { tag: 'select', baseClass: '_select', extraClass: 'k-select' },
  Option: { tag: 'option', isOption: true },
  Checkbox: { tag: 'input', baseClass: '_checkbox', defaultType: 'checkbox', void: true },
  Image: { tag: 'img', baseClass: '_img', void: true, hasSrcArg: true },
  Picture: { tag: 'picture', baseClass: '_pic', isPicture: true },
  Svg: { tag: 'span', baseClass: '_svg', isSvg: true },
  Divider: { tag: 'hr', baseClass: '_hr', void: true },
  Spacer: { tag: 'div', baseClass: '_grow' },
};

const VOID_TAGS = new Set(['input', 'img', 'hr', 'br', 'source']);

const LAYOUT_OPT_KEYS = new Set(['gap', 'pad', 'align', 'justify', 'wrap', 'cols']);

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

function camelToKebabCss(prop: string): string {
  return prop.startsWith('--') ? prop : prop.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`);
}

function formatStaticCssVal(prop: string, val: string | number | boolean): string {
  if (typeof val === 'number' && val !== 0 && !prop.startsWith('--') && !UNITLESS_CSS_PROPS.has(prop)) {
    return `${val}px`;
  }
  return String(val);
}

function escapeHtml(str: string): string {
  return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function escapeAttr(str: string): string {
  return escapeHtml(str).replace(/"/g, '&quot;');
}

function offsetToLineCol(source: string, offset: number): { line: number; column: number } {
  let line = 1;
  let lastNewline = -1;
  for (let i = 0; i < offset && i < source.length; i++) {
    if (source.charCodeAt(i) === 10) {
      line++;
      lastNewline = i;
    }
  }
  return { line, column: offset - lastNewline - 1 };
}

function findDirectParamMemberRead(
  node: AstNode | null | undefined,
  reactiveParams: Set<string>
): string | null {
  if (!node || typeof node !== 'object' || reactiveParams.size === 0) return null;
  if (isFnExpr(node)) return null; // Properly wrapped in arrow/function!
  if (
    node.type === 'MemberExpression' &&
    node.object?.type === 'Identifier' &&
    reactiveParams.has(node.object.name)
  ) {
    const prop = node.property?.name ?? node.property?.value ?? '...';
    return `${node.object.name}.${prop}`;
  }
  for (const k of Object.keys(node)) {
    if (k === 'start' || k === 'end' || k === 'type') continue;
    const v = node[k];
    if (Array.isArray(v)) {
      for (const item of v) {
        const hit = findDirectParamMemberRead(item, reactiveParams);
        if (hit) return hit;
      }
    } else if (v && typeof v === 'object') {
      const hit = findDirectParamMemberRead(v, reactiveParams);
      if (hit) return hit;
    }
  }
  return null;
}

let activeConstMap: Map<string, StaticConstValue> | null = null;
let activeShadowed: Set<string> | null = null;

function unwrapTsExpr(node: AstNode | null | undefined): AstNode | null | undefined {
  let cur = node;
  while (
    cur &&
    (cur.type === 'TSAsExpression' ||
      cur.type === 'TSSatisfiesExpression' ||
      cur.type === 'TSNonNullExpression' ||
      cur.type === 'TSTypeAssertion' ||
      cur.type === 'ParenthesizedExpression')
  ) {
    cur = cur.expression;
  }
  return cur;
}

function lookupConstValue(node: AstNode | null | undefined): StaticConstValue | undefined {
  const n = unwrapTsExpr(node);
  if (!n || !activeConstMap) return undefined;
  if (n.type === 'Identifier') {
    if (activeShadowed?.has(n.name)) return undefined;
    return activeConstMap.get(n.name);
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
      if (prop.type !== 'Property' || prop.computed) continue;
      const key = prop.key?.name ?? prop.key?.value;
      if (!key) continue;
      const val = extractStaticConstNode(prop.value);
      if (val !== undefined) {
        out[String(key)] = val;
        count++;
      }
    }
    return count > 0 ? out : undefined;
  }
  return undefined;
}

function collectPatternBindings(pat: AstNode | null | undefined, out: Set<string>): void {
  if (!pat || typeof pat !== 'object') return;
  if (pat.type === 'Identifier' && pat.name) {
    out.add(pat.name);
    return;
  }
  if (pat.type === 'AssignmentPattern') {
    collectPatternBindings(pat.left, out);
  } else if (pat.type === 'RestElement') {
    collectPatternBindings(pat.argument, out);
  } else if (pat.type === 'ArrayPattern') {
    for (const el of pat.elements ?? []) collectPatternBindings(el, out);
  } else if (pat.type === 'ObjectPattern') {
    for (const p of pat.properties ?? []) {
      collectPatternBindings(p.type === 'RestElement' ? p.argument : p.value, out);
    }
  }
}

function collectMutatedAndShadowed(
  program: AstNode
): { mutated: Set<string>; shadowed: Set<string> } {
  const mutated = new Set<string>();
  const shadowed = new Set<string>();

  const markMutatedRoot = (target: AstNode | null | undefined) => {
    let cur = unwrapTsExpr(target);
    while (cur?.type === 'MemberExpression') cur = unwrapTsExpr(cur.object);
    if (cur?.type === 'Identifier' && cur.name) mutated.add(cur.name);
  };

  const walk = (n: AstNode | AstNode[] | null | undefined, depth: number) => {
    if (!n || typeof n !== 'object') return;
    if (Array.isArray(n)) {
      for (const item of n) walk(item, depth);
      return;
    }
    if (n.type === 'AssignmentExpression') markMutatedRoot(n.left);
    if (n.type === 'UpdateExpression') markMutatedRoot(n.argument);

    if (
      n.type === 'FunctionDeclaration' ||
      n.type === 'FunctionExpression' ||
      n.type === 'ArrowFunctionExpression'
    ) {
      if (depth > 0 && n.id?.type === 'Identifier') shadowed.add(n.id.name);
      for (const p of n.params ?? []) collectPatternBindings(p, shadowed);
      walk(n.body, depth + 1);
      return;
    }
    if (n.type === 'CatchClause') {
      collectPatternBindings(n.param, shadowed);
      walk(n.body, depth + 1);
      return;
    }
    if (n.type === 'VariableDeclaration' && depth > 0) {
      for (const d of n.declarations ?? []) collectPatternBindings(d.id, shadowed);
    }

    for (const k of Object.keys(n)) {
      if (k === 'start' || k === 'end' || k === 'type') continue;
      const val = n[k];
      if (val && typeof val === 'object') walk(val, depth);
    }
  };

  walk(program.body ?? [], 0);
  return { mutated, shadowed };
}

export function extractModuleConstantsCore(
  code: string,
  id: string,
  parseFn: AstParserFn
): Record<string, StaticConstValue> {
  const parsed = parseFn(id, code);
  if (parsed.errors.length > 0) return {};
  const program = parsed.program as AstNode;
  const { mutated } = collectMutatedAndShadowed(program);
  const localMap = new Map<string, StaticConstValue>();
  const exported: Record<string, StaticConstValue> = {};

  const prevMap = activeConstMap;
  const prevShadow = activeShadowed;
  activeConstMap = localMap;
  activeShadowed = null;
  try {
    for (const stmt of program.body ?? []) {
      const isExport = stmt.type === 'ExportNamedDeclaration';
      const decl = isExport ? stmt.declaration : stmt;
      if (decl?.type === 'VariableDeclaration' && decl.kind === 'const') {
        for (const d of decl.declarations ?? []) {
          if (d.id?.type === 'Identifier' && !mutated.has(d.id.name)) {
            const val = extractStaticConstNode(d.init);
            if (val !== undefined) {
              localMap.set(d.id.name, val);
              if (isExport) exported[d.id.name] = val;
            }
          }
        }
      } else if (isExport && !stmt.source && Array.isArray(stmt.specifiers)) {
        for (const sp of stmt.specifiers) {
          const localName = sp.local?.name ?? sp.local?.value;
          const exportedName = sp.exported?.name ?? sp.exported?.value;
          if (localName && exportedName && localMap.has(localName)) {
            exported[exportedName] = localMap.get(localName)!;
          }
        }
      }
    }
  } finally {
    activeConstMap = prevMap;
    activeShadowed = prevShadow;
  }
  return exported;
}

function isFnExpr(node: AstNode | null | undefined): boolean {
  return Boolean(
    node && (node.type === 'ArrowFunctionExpression' || node.type === 'FunctionExpression')
  );
}

interface ChainStep {
  name: string;
  args: AstNode[];
}

interface UnwrappedChain {
  primitiveName: string;
  rootArgs: AstNode[];
  steps: ChainStep[];
}

function unwrapChain(node: AstNode, primAliases: Map<string, string>): UnwrappedChain | null {
  if (node.type !== 'CallExpression') return null;
  const steps: ChainStep[] = [];
  let curr: AstNode = node;

  while (curr.type === 'CallExpression') {
    const callee = curr.callee;
    if (callee.type === 'Identifier') {
      const canonical = primAliases.get(callee.name);
      if (!canonical) return null;
      steps.reverse();
      return {
        primitiveName: canonical,
        rootArgs: curr.arguments ?? [],
        steps,
      };
    }
    if (
      callee.type === 'MemberExpression' &&
      !callee.computed &&
      callee.property?.type === 'Identifier'
    ) {
      steps.push({ name: callee.property.name, args: curr.arguments ?? [] });
      curr = callee.object;
    } else {
      return null;
    }
  }
  return null;
}

interface Binding {
  path: number[];
  code: (targetVar: string) => string;
}

export interface CompileOptions {
  devSourceLoc?: boolean;
  resolveImportedConsts?: (
    importSource: string,
    importerId: string
  ) => Record<string, StaticConstValue> | null | undefined;
}

interface LowerCtx {
  source: string;
  fileLabel: string;
  devSourceLoc: boolean;
  sheet: AtomicCssSheet;
  primAliases: Map<string, string>;
  inlineableViews: Map<string, AstNode>;
  inliningStack: Set<string>;
  reactiveParams: Set<string>;
  warnings: CompileWarning[];
  seenWarnings: Set<string>;
  helperImports: Set<string>;
  coreHelperImports: Set<string>;
  templates: string[];
  stats: CompileStats;
  rewriteNestedExpr: (node: AstNode) => string;
}

interface ElementBuildResult {
  html: string;
  bindings: Binding[];
}

function warnUnwrappedRead(ctx: LowerCtx, argNode: AstNode | undefined, contextName: string): void {
  if (!argNode || isFnExpr(argNode)) return;
  const hit = findDirectParamMemberRead(argNode, ctx.reactiveParams);
  if (hit) {
    const dedupKey = `${argNode.start}:${contextName}:${hit}`;
    if (ctx.seenWarnings.has(dedupKey)) return;
    ctx.seenWarnings.add(dedupKey);
    const { line, column } = offsetToLineCol(ctx.source, argNode.start);
    ctx.warnings.push({
      message: `[Kanso] Unwrapped reactive model read "${hit}" in ${contextName}. Wrap reactive values in an arrow function: () => ${hit}`,
      line,
      column,
    });
  }
}

function lowerElement(
  node: AstNode,
  path: number[],
  ctx: LowerCtx
): ElementBuildResult | null {
  const chain = unwrapChain(node, ctx.primAliases);
  if (!chain) return null;

  const meta = PRIMITIVE_META[chain.primitiveName];
  if (!meta) return null;
  // Context-restricted HTML tags (`<option>`, `<tr>`, `<td>`, `<th>`) cannot sit bare at `<template>` root
  // across all HTML parsers; only lower them inside their parent `<select>` / `<table>` (`path.length > 0`).
  if (path.length === 0 && meta.isOption) return null;

  let tag = meta.tag;
  const classes = new Set<string>();
  if (meta.baseClass) {
    ctx.sheet.addStatic(meta.baseClass);
    classes.add(meta.baseClass);
  }
  if (meta.extraClass) classes.add(meta.extraClass);

  const attrs = new Map<string, string>();
  if (meta.defaultType) attrs.set('type', meta.defaultType);
  if (ctx.devSourceLoc && path.length === 0) {
    const { line } = offsetToLineCol(ctx.source, node.start);
    attrs.set('data-k-loc', `${ctx.fileLabel}:${line}`);
  }

  const bindings: Binding[] = [];
  const childNodesHtml: string[] = [];
  let childIndex = 0;
  let dynamicVariantGetter: string | null = null;
  let pictureImgIndex: number | null = null;
  const pictureImgAttrs = new Map<string, string>();

  const bindTextArg = (arg: AstNode) => {
    const lit = getStaticLiteral(arg);
    if (lit.ok) {
      childNodesHtml.push(escapeHtml(String(lit.value)));
      childIndex++;
    } else {
      childNodesHtml.push(' ');
      const textPath = [...path, childIndex];
      childIndex++;
      ctx.helperImports.add('_text');
      const exprSrc = isFnExpr(arg)
        ? ctx.source.slice(arg.start, arg.end)
        : `() => (${ctx.source.slice(arg.start, arg.end)})`;
      bindings.push({
        path: textPath,
        code: (t) => `_text(${t}, ${exprSrc});`,
      });
      ctx.stats.dynamicSlotsBound++;
    }
  };

  const appendChildAst = (child: AstNode) => {
    const lit = getStaticLiteral(child);
    if (lit.ok) {
      if (lit.value === false || lit.value === true) return;
      childNodesHtml.push(escapeHtml(String(lit.value)));
      childIndex++;
      return;
    }
    const loweredChild = lowerElement(child, [...path, childIndex], ctx);
    if (loweredChild) {
      childNodesHtml.push(loweredChild.html);
      bindings.push(...loweredChild.bindings);
      childIndex++;
    } else if (
      child.type === 'CallExpression' &&
      child.callee?.type === 'Identifier' &&
      (child.arguments?.length ?? 0) === 0 &&
      ctx.inlineableViews.has(child.callee.name) &&
      !ctx.inliningStack.has(child.callee.name)
    ) {
      // Static sub-view template fusion: inline pure 0-arg helper directly into parent `<template>`!
      const fnName = child.callee.name;
      ctx.inliningStack.add(fnName);
      const fused = lowerElement(ctx.inlineableViews.get(fnName)!, [...path, childIndex], ctx);
      ctx.inliningStack.delete(fnName);
      if (fused) {
        childNodesHtml.push(fused.html);
        bindings.push(...fused.bindings);
        childIndex++;
        return;
      }
      childNodesHtml.push('<!---->');
      const anchorPath = [...path, childIndex];
      childIndex++;
      ctx.helperImports.add('_mount');
      bindings.push({
        path: anchorPath,
        code: (t) => `_mount(${t}, ${ctx.rewriteNestedExpr(child)});`,
      });
      ctx.stats.dynamicSlotsBound++;
    } else {
      childNodesHtml.push('<!---->');
      const anchorPath = [...path, childIndex];
      childIndex++;
      ctx.helperImports.add('_mount');
      const targetExpr = child.type === 'SpreadElement' && child.argument ? child.argument : child;
      const exprSrc = ctx.rewriteNestedExpr(targetExpr);
      bindings.push({
        path: anchorPath,
        code: (t) => `_mount(${t}, ${exprSrc});`,
      });
      ctx.stats.dynamicSlotsBound++;
    }
  };

  // Handle root args
  if (meta.isOption) {
    const valArg = chain.rootArgs[0];
    const labelArg = chain.rootArgs[1];
    if (!valArg || !labelArg) return null;
    const vLit = getStaticLiteral(valArg);
    if (vLit.ok) {
      attrs.set('value', String(vLit.value));
    } else {
      ctx.helperImports.add('_attr');
      const exprSrc = isFnExpr(valArg)
        ? ctx.source.slice(valArg.start, valArg.end)
        : `() => (${ctx.source.slice(valArg.start, valArg.end)})`;
      bindings.push({
        path,
        code: (t) => `_attr(${t}, "value", ${exprSrc});`,
      });
      ctx.stats.dynamicSlotsBound++;
    }
    bindTextArg(labelArg);
  } else if (meta.isPicture) {
    const srcArg = chain.rootArgs[0];
    if (!srcArg) return null;
    const optsArg = unwrapTsExpr(chain.rootArgs[1]);
    const sourceItems: Array<{
      media?: string;
      type?: string;
      sizes?: string;
      srcsetNode?: AstNode;
      srcsetStatic?: string;
    }> = [];

    if (optsArg) {
      if (optsArg.type === 'ObjectExpression') {
        const namedProps = new Map<string, AstNode>();
        for (const p of optsArg.properties ?? []) {
          if (p.type !== 'Property' || p.computed) return null;
          const k = String(p.key?.name ?? p.key?.value ?? '');
          if (!k) return null;
          namedProps.set(k, p.value);
        }
        const pushShorthand = (key: string, extra: { media?: string; type?: string }) => {
          const n = namedProps.get(key);
          if (!n) return;
          sourceItems.push({ ...extra, srcsetNode: n });
        };
        pushShorthand('dark', { media: '(prefers-color-scheme: dark)' });
        pushShorthand('mobile', { media: '(max-width: 767px)' });
        pushShorthand('tablet', { media: '(max-width: 1023px)' });
        pushShorthand('avif', { type: 'image/avif' });
        pushShorthand('webp', { type: 'image/webp' });

        const rawSources = unwrapTsExpr(namedProps.get('sources'));
        if (rawSources) {
          if (rawSources.type !== 'ArrayExpression') return null;
          for (const el of rawSources.elements ?? []) {
            const elObj = unwrapTsExpr(el);
            if (!elObj || elObj.type !== 'ObjectExpression') return null;
            let media: string | undefined;
            let type: string | undefined;
            let sizes: string | undefined;
            let srcsetNode: AstNode | undefined;
            for (const sp of elObj.properties ?? []) {
              if (sp.type !== 'Property' || sp.computed) return null;
              const sk = String(sp.key?.name ?? sp.key?.value ?? '');
              if (sk === 'srcset') {
                srcsetNode = sp.value;
              } else if (sk === 'media' || sk === 'type' || sk === 'sizes') {
                const sLit = getStaticLiteral(sp.value);
                if (!sLit.ok) return null;
                if (sk === 'media') media = String(sLit.value);
                if (sk === 'type') type = String(sLit.value);
                if (sk === 'sizes') sizes = String(sLit.value);
              } else {
                return null;
              }
            }
            if (!srcsetNode) return null;
            sourceItems.push({ media, type, sizes, srcsetNode });
          }
        }
      } else {
        const resolvedObj = lookupConstValue(optsArg);
        if (!resolvedObj || typeof resolvedObj !== 'object') return null;
        if (typeof resolvedObj.dark === 'string')
          sourceItems.push({ media: '(prefers-color-scheme: dark)', srcsetStatic: resolvedObj.dark });
        if (typeof resolvedObj.mobile === 'string')
          sourceItems.push({ media: '(max-width: 767px)', srcsetStatic: resolvedObj.mobile });
        if (typeof resolvedObj.tablet === 'string')
          sourceItems.push({ media: '(max-width: 1023px)', srcsetStatic: resolvedObj.tablet });
        if (typeof resolvedObj.avif === 'string')
          sourceItems.push({ type: 'image/avif', srcsetStatic: resolvedObj.avif });
        if (typeof resolvedObj.webp === 'string')
          sourceItems.push({ type: 'image/webp', srcsetStatic: resolvedObj.webp });
      }
    }

    for (const item of sourceItems) {
      let sAttrs = '';
      if (item.media) sAttrs += ` media="${escapeAttr(item.media)}"`;
      if (item.type) sAttrs += ` type="${escapeAttr(item.type)}"`;
      if (item.sizes) sAttrs += ` sizes="${escapeAttr(item.sizes)}"`;
      if (item.srcsetStatic !== undefined) {
        sAttrs += ` srcset="${escapeAttr(item.srcsetStatic)}"`;
      } else if (item.srcsetNode) {
        const ssLit = getStaticLiteral(item.srcsetNode);
        if (ssLit.ok) {
          sAttrs += ` srcset="${escapeAttr(String(ssLit.value))}"`;
        } else {
          const srcNode = item.srcsetNode;
          const sourcePath = [...path, childIndex];
          ctx.helperImports.add('_attr');
          const exprSrc = isFnExpr(srcNode)
            ? ctx.source.slice(srcNode.start, srcNode.end)
            : `() => (${ctx.source.slice(srcNode.start, srcNode.end)})`;
          bindings.push({
            path: sourcePath,
            code: (t) => `_attr(${t}, "srcset", ${exprSrc});`,
          });
          ctx.stats.dynamicSlotsBound++;
        }
      }
      childNodesHtml.push(`<source${sAttrs}>`);
      childIndex++;
    }

    pictureImgIndex = childIndex++;
    childNodesHtml.push('');
    const sLit = getStaticLiteral(srcArg);
    if (sLit.ok) {
      pictureImgAttrs.set('src', String(sLit.value));
    } else {
      const imgPath = [...path, pictureImgIndex];
      ctx.helperImports.add('_attr');
      const exprSrc = isFnExpr(srcArg)
        ? ctx.source.slice(srcArg.start, srcArg.end)
        : `() => (${ctx.source.slice(srcArg.start, srcArg.end)})`;
      bindings.push({
        path: imgPath,
        code: (t) => `_attr(${t}, "src", ${exprSrc});`,
      });
      ctx.stats.dynamicSlotsBound++;
    }
  } else if (meta.isSvg && chain.rootArgs[0]) {
    const arg = chain.rootArgs[0];
    const lit = getStaticLiteral(arg);
    if (lit.ok) {
      childNodesHtml.push(String(lit.value));
      childIndex++;
    } else {
      ctx.helperImports.add('createEffect');
      const exprSrc = isFnExpr(arg)
        ? ctx.source.slice(arg.start, arg.end)
        : `() => (${ctx.source.slice(arg.start, arg.end)})`;
      bindings.push({
        path,
        code: (t) => `createEffect(() => { ${t}.innerHTML = String((${exprSrc})()); });`,
      });
      ctx.stats.dynamicSlotsBound++;
    }
  } else if (meta.hasTextArg && chain.rootArgs[0]) {
    bindTextArg(chain.rootArgs[0]);
  } else if (meta.hasSrcArg && chain.rootArgs[0]) {
    const arg = chain.rootArgs[0];
    const lit = getStaticLiteral(arg);
    if (lit.ok) {
      attrs.set('src', String(lit.value));
    } else {
      ctx.helperImports.add('_attr');
      const exprSrc = isFnExpr(arg)
        ? ctx.source.slice(arg.start, arg.end)
        : `() => (${ctx.source.slice(arg.start, arg.end)})`;
      bindings.push({
        path,
        code: (t) => `_attr(${t}, "src", ${exprSrc});`,
      });
      ctx.stats.dynamicSlotsBound++;
    }
  } else if (chain.rootArgs.length > 0) {
    const firstArg = chain.rootArgs[0];
    const isOptsObj =
      firstArg?.type === 'ObjectExpression' &&
      (firstArg.properties ?? []).every(
        (p: AstNode) =>
          p.type === 'Property' &&
          !p.computed &&
          LAYOUT_OPT_KEYS.has(String(p.key?.name ?? p.key?.value ?? ''))
      );

    if (isOptsObj) {
      for (const prop of firstArg.properties ?? []) {
        const key = prop.key?.name ?? prop.key?.value;
        const lit = getStaticLiteral(prop.value);
        if (!lit.ok) {
          warnUnwrappedRead(ctx, prop.value, `${chain.primitiveName}({ ${key} })`);
          return null;
        }
        switch (key) {
          case 'gap':
            classes.add(ctx.sheet.gap(lit.value as number | string));
            break;
          case 'pad':
            classes.add(ctx.sheet.pad(lit.value as number | string));
            break;
          case 'align':
            classes.add(ctx.sheet.addStatic(`_al_${lit.value}`));
            break;
          case 'justify':
            classes.add(ctx.sheet.addStatic(`_ju_${lit.value}`));
            break;
          case 'wrap':
            if (lit.value) classes.add(ctx.sheet.addStatic('_wrap'));
            break;
          case 'cols':
            classes.add(ctx.sheet.cols(lit.value as number | string));
            break;
        }
      }
      for (let i = 1; i < chain.rootArgs.length; i++) {
        appendChildAst(chain.rootArgs[i]);
      }
    } else if (firstArg?.type === 'ObjectExpression') {
      // Unknown option key inside first ObjectExpression -> bail out cleanly
      return null;
    } else {
      // Direct variadic children: `Row(Text('A'), Text('B'))`
      for (const child of chain.rootArgs) {
        appendChildAst(child);
      }
    }
  }

  // Handle modifier chain
  let hasDragOverStep = false;
  let hasDropStep = false;

  for (const step of chain.steps) {
    const a0 = step.args[0];
    const a1 = step.args[1];

    if (step.name === 'children') {
      for (const child of step.args) {
        appendChildAst(child);
      }
      continue;
    }

    if (step.name === 'css' && a0) {
      if (a0.type !== 'ObjectExpression') return null;
      for (const p of a0.properties ?? []) {
        if (p.type !== 'Property' || p.computed) return null;
      }
      for (const p of a0.properties ?? []) {
        const rawKey = String(p.key?.name ?? p.key?.value);
        const kebab = camelToKebabCss(rawKey);
        const lit = getStaticLiteral(p.value);
        if (lit.ok) {
          classes.add(ctx.sheet.customCss(kebab, formatStaticCssVal(rawKey, lit.value)));
        } else {
          ctx.helperImports.add('_style');
          const rawExpr = isFnExpr(p.value)
            ? `(${ctx.source.slice(p.value.start, p.value.end)})()`
            : `(${ctx.source.slice(p.value.start, p.value.end)})`;
          const needsPx = !rawKey.startsWith('--') && !UNITLESS_CSS_PROPS.has(rawKey);
          const getterSrc = needsPx
            ? `() => { const _v = ${rawExpr}; return typeof _v === "number" && _v !== 0 ? _v + "px" : String(_v); }`
            : `() => String(${rawExpr})`;
          bindings.push({
            path,
            code: (t) => `_style(${t}, ${JSON.stringify(rawKey)}, ${getterSrc});`,
          });
          ctx.stats.dynamicSlotsBound++;
        }
      }
      continue;
    }

    // Event handlers
    if ((step.name === 'onPress' || step.name === 'click') && a0) {
      ctx.helperImports.add('_on');
      const fnSrc = ctx.source.slice(a0.start, a0.end);
      bindings.push({
        path,
        code: (t) => `_on(${t}, "click", ${fnSrc});`,
      });
      ctx.stats.dynamicSlotsBound++;
      continue;
    }
    if (step.name === 'onInput' && a0) {
      ctx.helperImports.add('_input');
      const fnSrc = ctx.source.slice(a0.start, a0.end);
      bindings.push({
        path,
        code: (t) => `_input(${t}, ${fnSrc});`,
      });
      ctx.stats.dynamicSlotsBound++;
      continue;
    }
    if (step.name === 'onChange' && a0) {
      ctx.helperImports.add('_on');
      const fnSrc = ctx.source.slice(a0.start, a0.end);
      bindings.push({
        path,
        code: (t) =>
          `_on(${t}, "change", (_e) => { const _el = _e.target; (${fnSrc})(_el.value, Boolean(_el.checked), _e); });`,
      });
      ctx.stats.dynamicSlotsBound++;
      continue;
    }
    if (step.name === 'onSubmit' && a0) {
      ctx.helperImports.add('_on');
      const fnSrc = ctx.source.slice(a0.start, a0.end);
      bindings.push({
        path,
        code: (t) =>
          `_on(${t}, "submit", (_e) => { _e.preventDefault(); (${fnSrc})(new FormData(_e.currentTarget), _e); });`,
      });
      ctx.stats.dynamicSlotsBound++;
      continue;
    }
    if (step.name === 'onKeyDown' && a0) {
      ctx.helperImports.add('_on');
      const fnSrc = ctx.source.slice(a0.start, a0.end);
      bindings.push({
        path,
        code: (t) => `_on(${t}, "keydown", ${fnSrc});`,
      });
      ctx.stats.dynamicSlotsBound++;
      continue;
    }
    if ((step.name === 'onDblClick' || step.name === 'dblclick') && a0) {
      ctx.helperImports.add('_on');
      const fnSrc = ctx.source.slice(a0.start, a0.end);
      bindings.push({
        path,
        code: (t) => `_on(${t}, "dblclick", ${fnSrc});`,
      });
      ctx.stats.dynamicSlotsBound++;
      continue;
    }
    if (
      (step.name === 'onBlur' ||
        step.name === 'onFocus' ||
        step.name === 'onMouseEnter' ||
        step.name === 'onMouseLeave' ||
        step.name === 'enter' ||
        step.name === 'leave' ||
        step.name === 'onDragStart' ||
        step.name === 'onDragEnd' ||
        step.name === 'onDragLeave') &&
      a0
    ) {
      ctx.helperImports.add('_on');
      const evMap: Record<string, string> = {
        onBlur: 'blur',
        onFocus: 'focus',
        onMouseEnter: 'mouseenter',
        onMouseLeave: 'mouseleave',
        enter: 'mouseenter',
        leave: 'mouseleave',
        onDragStart: 'dragstart',
        onDragEnd: 'dragend',
        onDragLeave: 'dragleave',
      };
      const fnSrc = ctx.source.slice(a0.start, a0.end);
      bindings.push({
        path,
        code: (t) => `_on(${t}, "${evMap[step.name]}", ${fnSrc});`,
      });
      ctx.stats.dynamicSlotsBound++;
      continue;
    }
    if (step.name === 'onDragOver' && a0) {
      hasDragOverStep = true;
      ctx.helperImports.add('_on');
      const fnSrc = ctx.source.slice(a0.start, a0.end);
      bindings.push({
        path,
        code: (t) => `_on(${t}, "dragover", (_e) => { _e.preventDefault(); (${fnSrc})(_e); });`,
      });
      ctx.stats.dynamicSlotsBound++;
      continue;
    }
    if (step.name === 'onDrop' && a0) {
      hasDropStep = true;
      ctx.helperImports.add('_on');
      const fnSrc = ctx.source.slice(a0.start, a0.end);
      bindings.push({
        path,
        code: (t) => `_on(${t}, "drop", (_e) => { _e.preventDefault(); (${fnSrc})(_e); });`,
      });
      ctx.stats.dynamicSlotsBound++;
      continue;
    }
    if (step.name === 'ref' && a0) {
      const fnSrc = ctx.source.slice(a0.start, a0.end);
      bindings.push({
        path,
        code: (t) => `(${fnSrc})(${t});`,
      });
      ctx.stats.dynamicSlotsBound++;
      continue;
    }
    if (step.name === 'autofocus') {
      const lit = a0 ? getStaticLiteral(a0) : { ok: true as const, value: true };
      if (lit.ok) {
        if (lit.value) {
          attrs.set('autofocus', '');
          bindings.push({
            path,
            code: (t) => `queueMicrotask(() => ${t}.focus?.());`,
          });
          ctx.stats.dynamicSlotsBound++;
        }
      } else if (a0) {
        const raw = isFnExpr(a0) ? `(${ctx.source.slice(a0.start, a0.end)})()` : `(${ctx.source.slice(a0.start, a0.end)})`;
        bindings.push({
          path,
          code: (t) => `if (${raw}) queueMicrotask(() => ${t}.focus?.());`,
        });
        ctx.stats.dynamicSlotsBound++;
      }
      continue;
    }
    if (step.name === 'draggable') {
      const lit = a0 ? getStaticLiteral(a0) : { ok: true as const, value: true };
      if (lit.ok) {
        attrs.set('draggable', lit.value ? 'true' : 'false');
      } else if (a0) {
        ctx.helperImports.add('_attr');
        const raw = isFnExpr(a0) ? `(${ctx.source.slice(a0.start, a0.end)})()` : `(${ctx.source.slice(a0.start, a0.end)})`;
        bindings.push({
          path,
          code: (t) => `_attr(${t}, "draggable", () => (${raw} ? "true" : "false"));`,
        });
        ctx.stats.dynamicSlotsBound++;
      }
      continue;
    }
    if (step.name === 'border') {
      if (!a0) {
        classes.add(ctx.sheet.border('1px solid var(--k-border)'));
      } else {
        const lit = getStaticLiteral(a0);
        if (lit.ok) {
          classes.add(ctx.sheet.border(String(lit.value)));
        } else {
          ctx.helperImports.add('_style');
          const exprSrc = isFnExpr(a0)
            ? ctx.source.slice(a0.start, a0.end)
            : `() => (${ctx.source.slice(a0.start, a0.end)})`;
          bindings.push({
            path,
            code: (t) => `_style(${t}, "border", ${exprSrc});`,
          });
          ctx.stats.dynamicSlotsBound++;
        }
      }
      continue;
    }
    if (step.name === 'shadow' && a0) {
      const lit = getStaticLiteral(a0);
      if (lit.ok) {
        classes.add(ctx.sheet.shadow(String(lit.value)));
      } else {
        ctx.helperImports.add('_style');
        const exprSrc = isFnExpr(a0)
          ? ctx.source.slice(a0.start, a0.end)
          : `() => (${ctx.source.slice(a0.start, a0.end)})`;
        bindings.push({
          path,
          code: (t) => `_style(${t}, "boxShadow", ${exprSrc});`,
        });
        ctx.stats.dynamicSlotsBound++;
      }
      continue;
    }

    // Potentially reactive modifiers (auto-wrapped into O(1) Signal getters when non-literal!)
    if (step.name === 'tone' && a0) {
      const lit = getStaticLiteral(a0);
      if (lit.ok) {
        classes.add(ctx.sheet.addStatic(`_t_${lit.value}`));
      } else {
        ctx.helperImports.add('_style');
        const exprSrc = isFnExpr(a0)
          ? ctx.source.slice(a0.start, a0.end)
          : `() => (${ctx.source.slice(a0.start, a0.end)})`;
        bindings.push({
          path,
          code: (t) =>
            `_style(${t}, "color", () => { const _v = (${exprSrc})(); return _v === "default" ? "var(--k-text)" : "var(--k-" + _v + ")"; });`,
        });
        ctx.stats.dynamicSlotsBound++;
      }
      continue;
    }
    if (step.name === 'variant' && a0) {
      const lit = getStaticLiteral(a0);
      if (lit.ok) {
        classes.add(ctx.sheet.addStatic(`_v_${lit.value}`));
      } else {
        ctx.sheet.addStatic('_v_primary');
        ctx.sheet.addStatic('_v_secondary');
        ctx.sheet.addStatic('_v_ghost');
        ctx.sheet.addStatic('_v_danger');
        ctx.helperImports.add('_class');
        dynamicVariantGetter = isFnExpr(a0)
          ? ctx.source.slice(a0.start, a0.end)
          : `() => (${ctx.source.slice(a0.start, a0.end)})`;
        ctx.stats.dynamicSlotsBound++;
      }
      continue;
    }
    if ((step.name === 'bg' || step.name === 'color') && a0) {
      const lit = getStaticLiteral(a0);
      if (lit.ok) {
        classes.add(
          step.name === 'bg'
            ? ctx.sheet.bg(String(lit.value))
            : ctx.sheet.color(String(lit.value))
        );
      } else {
        ctx.helperImports.add('_style');
        const prop = step.name === 'bg' ? 'background' : 'color';
        const exprSrc = isFnExpr(a0)
          ? ctx.source.slice(a0.start, a0.end)
          : `() => (${ctx.source.slice(a0.start, a0.end)})`;
        bindings.push({
          path,
          code: (t) => `_style(${t}, "${prop}", ${exprSrc});`,
        });
        ctx.stats.dynamicSlotsBound++;
      }
      continue;
    }
    if (step.name === 'opacity' && a0) {
      const lit = getStaticLiteral(a0);
      if (lit.ok) {
        classes.add(ctx.sheet.opacity(Number(lit.value)));
      } else {
        ctx.helperImports.add('_style');
        const exprSrc = isFnExpr(a0)
          ? ctx.source.slice(a0.start, a0.end)
          : `() => (${ctx.source.slice(a0.start, a0.end)})`;
        bindings.push({
          path,
          code: (t) => `_style(${t}, "opacity", () => String((${exprSrc})()));`,
        });
        ctx.stats.dynamicSlotsBound++;
      }
      continue;
    }
    if (
      (step.name === 'value' ||
        step.name === 'disabled' ||
        step.name === 'checked' ||
        step.name === 'alt' ||
        step.name === 'srcset' ||
        step.name === 'sizes' ||
        step.name === 'loading' ||
        step.name === 'decoding' ||
        step.name === 'placeholder' ||
        step.name === 'id') &&
      a0
    ) {
      const isPicImgAttr =
        pictureImgIndex !== null &&
        (step.name === 'alt' ||
          step.name === 'srcset' ||
          step.name === 'sizes' ||
          step.name === 'loading' ||
          step.name === 'decoding');
      const targetAttrs = isPicImgAttr ? pictureImgAttrs : attrs;
      const targetPath = isPicImgAttr ? [...path, pictureImgIndex!] : path;
      const lit = getStaticLiteral(a0);
      if (lit.ok) {
        if (step.name === 'disabled' || step.name === 'checked') {
          if (lit.value) targetAttrs.set(step.name, '');
        } else {
          targetAttrs.set(step.name, String(lit.value));
        }
      } else {
        ctx.helperImports.add('_attr');
        const exprSrc = isFnExpr(a0)
          ? ctx.source.slice(a0.start, a0.end)
          : `() => (${ctx.source.slice(a0.start, a0.end)})`;
        bindings.push({
          path: targetPath,
          code: (t) => `_attr(${t}, "${step.name}", ${exprSrc});`,
        });
        ctx.stats.dynamicSlotsBound++;
      }
      continue;
    }
    if (step.name === 'aria' && a0 && a1) {
      const kLit = getStaticLiteral(a0);
      if (!kLit.ok) return null;
      const attrName = `aria-${kLit.value}`;
      const vLit = getStaticLiteral(a1);
      if (vLit.ok) {
        attrs.set(attrName, String(vLit.value));
      } else {
        ctx.helperImports.add('_attr');
        const exprSrc = isFnExpr(a1)
          ? ctx.source.slice(a1.start, a1.end)
          : `() => (${ctx.source.slice(a1.start, a1.end)})`;
        bindings.push({
          path,
          code: (t) => `_attr(${t}, "${attrName}", ${exprSrc});`,
        });
        ctx.stats.dynamicSlotsBound++;
      }
      continue;
    }
    if (step.name === 'fullHeight' && step.args.length === 0) {
      classes.add(ctx.sheet.height('100%'));
      continue;
    }
    if (step.name === 'role' && a0) {
      const lit = getStaticLiteral(a0);
      if (lit.ok) {
        attrs.set('role', String(lit.value));
      } else {
        ctx.helperImports.add('_attr');
        const exprSrc = isFnExpr(a0)
          ? ctx.source.slice(a0.start, a0.end)
          : `() => (${ctx.source.slice(a0.start, a0.end)})`;
        bindings.push({
          path,
          code: (t) => `_attr(${t}, "role", ${exprSrc});`,
        });
        ctx.stats.dynamicSlotsBound++;
      }
      continue;
    }
    if (step.name === 'attr' && a0 && a1) {
      const kLit = getStaticLiteral(a0);
      if (!kLit.ok) return null;
      const attrName = String(kLit.value);
      const vLit = getStaticLiteral(a1);
      if (vLit.ok) {
        if (vLit.value === true) attrs.set(attrName, '');
        else if (vLit.value !== false) attrs.set(attrName, String(vLit.value));
      } else {
        ctx.helperImports.add('_attr');
        const exprSrc = isFnExpr(a1)
          ? ctx.source.slice(a1.start, a1.end)
          : `() => (${ctx.source.slice(a1.start, a1.end)})`;
        bindings.push({
          path,
          code: (t) => `_attr(${t}, ${JSON.stringify(attrName)}, ${exprSrc});`,
        });
        ctx.stats.dynamicSlotsBound++;
      }
      continue;
    }
    if (step.name === 'on' && a0 && a1) {
      const evLit = getStaticLiteral(a0);
      if (!evLit.ok) return null;
      ctx.helperImports.add('_on');
      const fnCode = ctx.rewriteNestedExpr(a1);
      bindings.push({
        path,
        code: (t) => `_on(${t}, ${JSON.stringify(String(evLit.value))}, ${fnCode});`,
      });
      ctx.stats.dynamicSlotsBound++;
      continue;
    }

    if ((step.name === 'hover' || step.name === 'focus' || step.name === 'active') && a0) {
      const spec = parseStaticObject(a0) as StateStyleSpec | null;
      if (!spec) return null;
      for (const cls of ctx.sheet.pseudoState(step.name, spec)) classes.add(cls);
      continue;
    }
    if (step.name === 'groupHover' && a0) {
      const spec = parseStaticObject(a0) as StateStyleSpec | null;
      if (!spec) return null;
      for (const cls of ctx.sheet.groupHoverState(spec)) classes.add(cls);
      continue;
    }
    if ((step.name === 'sm' || step.name === 'md' || step.name === 'lg') && a0) {
      const spec = parseStaticObject(a0) as ResponsiveSpec | null;
      if (!spec) return null;
      for (const cls of ctx.sheet.responsive(step.name, spec)) classes.add(cls);
      continue;
    }
    if (step.name === 'dark' && a0) {
      const spec = parseStaticObject(a0) as StateStyleSpec | null;
      if (!spec) return null;
      for (const cls of ctx.sheet.darkState(spec)) classes.add(cls);
      continue;
    }
    if (step.name === 'cq' && a0 && a1) {
      const wLit = getStaticLiteral(a0);
      const spec = parseStaticObject(a1) as ResponsiveSpec | null;
      if (!wLit.ok || typeof wLit.value !== 'number' || !spec) return null;
      for (const cls of ctx.sheet.containerQuery(wLit.value, spec)) classes.add(cls);
      continue;
    }
    if (step.name === 'container') {
      if (!a0) {
        classes.add(ctx.sheet.container());
        continue;
      }
      const cLit = getStaticLiteral(a0);
      if (!cLit.ok) return null;
      classes.add(ctx.sheet.container(String(cLit.value)));
      continue;
    }
    if (step.name === 'animate' && a0) {
      const aLit = getStaticLiteral(a0);
      if (aLit.ok) {
        classes.add(ctx.sheet.animate(String(aLit.value)));
      } else {
        ctx.helperImports.add('_style');
        const exprSrc = isFnExpr(a0)
          ? ctx.source.slice(a0.start, a0.end)
          : `() => (${ctx.source.slice(a0.start, a0.end)})`;
        bindings.push({
          path,
          code: (t) => `_style(${t}, "animation", ${exprSrc});`,
        });
        ctx.stats.dynamicSlotsBound++;
      }
      continue;
    }
    if (step.name === 'use' && a0) {
      ctx.coreHelperImports.add('_use');
      const dirSrc = ctx.source.slice(a0.start, a0.end);
      if (a1) {
        const optGetter = isFnExpr(a1)
          ? ctx.source.slice(a1.start, a1.end)
          : `() => (${ctx.source.slice(a1.start, a1.end)})`;
        bindings.push({
          path,
          code: (t) => `_use(${t}, ${dirSrc}, ${optGetter});`,
        });
      } else {
        bindings.push({
          path,
          code: (t) => `_use(${t}, ${dirSrc});`,
        });
      }
      ctx.stats.dynamicSlotsBound++;
      continue;
    }

    if (
      (step.name === 'gap' ||
        step.name === 'pad' ||
        step.name === 'padX' ||
        step.name === 'padY' ||
        step.name === 'width' ||
        step.name === 'height' ||
        step.name === 'maxWidth' ||
        step.name === 'maxHeight' ||
        step.name === 'size' ||
        step.name === 'radius' ||
        step.name === 'font') &&
      a0
    ) {
      const sLit = getStaticLiteral(a0);
      if (sLit.ok) {
        const val = sLit.value as number | string;
        switch (step.name) {
          case 'gap':
            classes.add(ctx.sheet.gap(val));
            break;
          case 'pad':
            classes.add(ctx.sheet.pad(val));
            break;
          case 'padX':
            classes.add(ctx.sheet.padX(val));
            break;
          case 'padY':
            classes.add(ctx.sheet.padY(val));
            break;
          case 'width':
            classes.add(ctx.sheet.width(val));
            break;
          case 'height':
            classes.add(ctx.sheet.height(val));
            break;
          case 'maxWidth':
            classes.add(ctx.sheet.maxWidth(val));
            break;
          case 'maxHeight':
            classes.add(ctx.sheet.maxHeight(val));
            break;
          case 'size':
            classes.add(ctx.sheet.size(val));
            break;
          case 'radius':
            classes.add(ctx.sheet.radius(val));
            break;
          case 'font':
            classes.add(ctx.sheet.font(val));
            break;
        }
      } else {
        ctx.helperImports.add('_style');
        const rawExpr = isFnExpr(a0)
          ? `(${ctx.source.slice(a0.start, a0.end)})()`
          : `(${ctx.source.slice(a0.start, a0.end)})`;
        const sizeGetter = `() => { const _v = ${rawExpr}; return typeof _v === "number" ? _v + "px" : String(_v); }`;
        const propMap: Record<string, string[]> = {
          gap: ['gap'],
          pad: ['padding'],
          padX: ['paddingLeft', 'paddingRight'],
          padY: ['paddingTop', 'paddingBottom'],
          width: ['width'],
          height: ['height'],
          maxWidth: ['maxWidth'],
          maxHeight: ['maxHeight'],
          size: ['width', 'height'],
          radius: ['borderRadius'],
          font: ['fontSize'],
        };
        for (const cssProp of propMap[step.name]) {
          bindings.push({
            path,
            code: (t) => `_style(${t}, "${cssProp}", ${sizeGetter});`,
          });
          ctx.stats.dynamicSlotsBound++;
        }
      }
      continue;
    }

    // Static-only modifiers
    const lit = getStaticLiteral(a0);
    if (a0 && !lit.ok) {
      warnUnwrappedRead(ctx, a0, `.${step.name}(...)`);
    }
    switch (step.name) {
      case 'as':
        if (!lit.ok) return null;
        tag = String(lit.value);
        if (tag !== 'button') attrs.delete('type');
        break;
      case 'type':
        if (!lit.ok) return null;
        attrs.set('type', String(lit.value));
        break;
      case 'name':
        if (!lit.ok) return null;
        attrs.set('name', String(lit.value));
        break;
      case 'rows':
        if (!lit.ok) return null;
        attrs.set('rows', String(lit.value));
        break;
      case 'forId':
        if (!lit.ok) return null;
        attrs.set('for', String(lit.value));
        break;
      case 'gap':
        if (!lit.ok) return null;
        classes.add(ctx.sheet.gap(lit.value as number | string));
        break;
      case 'pad':
        if (!lit.ok) return null;
        classes.add(ctx.sheet.pad(lit.value as number | string));
        break;
      case 'padX':
        if (!lit.ok) return null;
        classes.add(ctx.sheet.padX(lit.value as number | string));
        break;
      case 'padY':
        if (!lit.ok) return null;
        classes.add(ctx.sheet.padY(lit.value as number | string));
        break;
      case 'width':
        if (!lit.ok) return null;
        classes.add(ctx.sheet.width(lit.value as number | string));
        break;
      case 'height':
        if (!lit.ok) return null;
        classes.add(ctx.sheet.height(lit.value as number | string));
        break;
      case 'maxWidth':
        if (!lit.ok) return null;
        classes.add(ctx.sheet.maxWidth(lit.value as number | string));
        break;
      case 'maxHeight':
        if (!lit.ok) return null;
        classes.add(ctx.sheet.maxHeight(lit.value as number | string));
        break;
      case 'scrollY':
        classes.add(ctx.sheet.addStatic('_ovy'));
        break;
      case 'overflowHidden':
      case 'clip':
        classes.add(ctx.sheet.addStatic('_ovh'));
        break;
      case 'transition': {
        const tv = a0 ? (lit.ok ? String(lit.value) : null) : 'all .25s cubic-bezier(.22,1,.36,1)';
        if (tv === null) return null;
        classes.add(ctx.sheet.transition(tv));
        break;
      }
      case 'fit':
        if (!lit.ok) return null;
        classes.add(ctx.sheet.fit(String(lit.value)));
        break;
      case 'unstyled':
        classes.delete('_btn');
        classes.delete('k-btn');
        classes.add(ctx.sheet.addStatic('_unstyled'));
        break;
      case 'group':
        classes.add('k-group');
        break;
      case 'pointer':
        if (!a0 || (lit.ok && lit.value)) classes.add(ctx.sheet.addStatic('_ptr'));
        break;
      case 'shrink': {
        const val = a0 ? (lit.ok ? Number(lit.value) : null) : 0;
        if (val === null) return null;
        classes.add(ctx.sheet.shrink(val));
        break;
      }
      case 'clamp':
        if (!lit.ok) return null;
        classes.add(ctx.sheet.clamp(Number(lit.value)));
        break;
      case 'sticky': {
        const topVal = a0 ? (lit.ok ? (lit.value as number | string) : null) : 0;
        if (topVal === null) return null;
        classes.add(ctx.sheet.sticky(topVal));
        break;
      }
      case 'shadow':
        if (!lit.ok) return null;
        classes.add(ctx.sheet.shadow(String(lit.value)));
        break;
      case 'size':
        if (!lit.ok) return null;
        classes.add(ctx.sheet.size(lit.value as number | string));
        break;
      case 'grow':
        if (!a0 || (lit.ok && lit.value)) classes.add(ctx.sheet.addStatic('_grow'));
        break;
      case 'align':
        if (!lit.ok) return null;
        classes.add(ctx.sheet.addStatic(`_al_${lit.value}`));
        break;
      case 'justify':
        if (!lit.ok) return null;
        classes.add(ctx.sheet.addStatic(`_ju_${lit.value}`));
        break;
      case 'wrap':
        if (!a0 || (lit.ok && lit.value)) classes.add(ctx.sheet.addStatic('_wrap'));
        break;
      case 'surface':
        if (!lit.ok) return null;
        classes.add(ctx.sheet.addStatic(`_s_${lit.value}`));
        break;
      case 'variant':
        if (!lit.ok) return null;
        classes.add(ctx.sheet.addStatic(`_v_${lit.value}`));
        break;
      case 'radius':
        if (!lit.ok) return null;
        classes.add(ctx.sheet.radius(lit.value as number | string));
        break;
      case 'round':
        if (!a0 || (lit.ok && lit.value === 'full')) classes.add(ctx.sheet.addStatic('_rf'));
        else if (lit.ok) classes.add(ctx.sheet.radius(lit.value as number));
        else return null;
        break;
      case 'border':
        if (!a0) classes.add(ctx.sheet.border('1px solid var(--k-border)'));
        else if (lit.ok) classes.add(ctx.sheet.border(String(lit.value)));
        else return null;
        break;
      case 'font':
        if (!lit.ok) return null;
        classes.add(ctx.sheet.font(lit.value as number | string));
        break;
      case 'bold':
        if (!a0 || (lit.ok && lit.value)) classes.add(ctx.sheet.addStatic('_fw7'));
        break;
      case 'mono':
        if (!a0 || (lit.ok && lit.value)) classes.add(ctx.sheet.addStatic('_mono'));
        break;
      case 'heading': {
        const level = a0 ? (lit.ok ? Number(lit.value) : null) : 2;
        if (level === null) return null;
        tag = `h${level}`;
        classes.add(ctx.sheet.addStatic(`_h${level}`));
        break;
      }
      case 'center':
        classes.add(ctx.sheet.addStatic('_mxa'));
        break;
      case 'tabular':
        classes.add(ctx.sheet.addStatic('_tnum'));
        break;
      case 'between':
        classes.add(ctx.sheet.addStatic('_al_center'));
        classes.add(ctx.sheet.addStatic('_ju_between'));
        break;
      case 'middle':
        classes.add(ctx.sheet.addStatic('_al_center'));
        break;
      case 'card':
        classes.add(ctx.sheet.addStatic('_s_card'));
        break;
      case 'panel':
        classes.add(ctx.sheet.addStatic('_s_panel'));
        break;
      case 'pill':
        classes.add(ctx.sheet.addStatic('_rf'));
        break;
      case 'muted':
        classes.add(ctx.sheet.addStatic('_t_muted'));
        break;
      case 'success':
        classes.add(ctx.sheet.addStatic('_t_success'));
        break;
      case 'primary':
        classes.add(ctx.sheet.addStatic(tag === 'button' ? '_v_primary' : '_t_primary'));
        break;
      case 'secondary':
        classes.add(ctx.sheet.addStatic('_v_secondary'));
        break;
      case 'ghost':
        classes.add(ctx.sheet.addStatic('_v_ghost'));
        break;
      case 'danger':
        classes.add(ctx.sheet.addStatic(tag === 'button' ? '_v_danger' : '_t_danger'));
        break;
      case 'strike':
        classes.add(ctx.sheet.addStatic('_strike'));
        break;
      case 'underline':
        classes.add(ctx.sheet.addStatic('_uline'));
        break;
      case 'fullWidth':
        classes.add(ctx.sheet.width('100%'));
        break;
      case 'placeholder':
        if (!lit.ok) return null;
        attrs.set('placeholder', String(lit.value));
        break;
      case 'alt':
        if (!lit.ok) return null;
        attrs.set('alt', String(lit.value));
        break;
      case 'id':
        if (!lit.ok) return null;
        attrs.set('id', String(lit.value));
        break;
      case 'class':
        if (!lit.ok) return null;
        for (const c of String(lit.value).split(/\s+/)) {
          if (c) classes.add(c);
        }
        break;
      default:
        return null;
    }
  }

  if (hasDropStep && !hasDragOverStep) {
    ctx.helperImports.add('_on');
    bindings.push({
      path,
      code: (t) => `_on(${t}, "dragover", (_e) => _e.preventDefault());`,
    });
    ctx.stats.dynamicSlotsBound++;
  }

  if (dynamicVariantGetter) {
    const vg = dynamicVariantGetter;
    bindings.push({
      path,
      code: (t) =>
        `for (const _k of ["primary","secondary","ghost","danger"]) _class(${t}, "_v_" + _k, () => (${vg})() === _k);`,
    });
  }

  let attrStr = '';
  if (classes.size > 0) {
    attrStr += ` class="${Array.from(classes).join(' ')}"`;
  }
  for (const [k, v] of attrs) {
    attrStr += v === '' ? ` ${k}` : ` ${k}="${escapeAttr(v)}"`;
  }

  if (pictureImgIndex !== null) {
    let imgAttrStr = '';
    for (const [k, v] of pictureImgAttrs) {
      imgAttrStr += v === '' ? ` ${k}` : ` ${k}="${escapeAttr(v)}"`;
    }
    childNodesHtml[pictureImgIndex] = `<img${imgAttrStr}>`;
  }

  ctx.stats.staticNodesEvaporated++;

  const isVoid = meta.void || VOID_TAGS.has(tag);
  const html = isVoid
    ? `<${tag}${attrStr}>`
    : `<${tag}${attrStr}>${childNodesHtml.join('')}</${tag}>`;

  return { html, bindings };
}

function emitLoweredCall(res: ElementBuildResult, ctx: LowerCtx): string {
  const tplId = `_t${ctx.templates.length}`;
  ctx.templates.push(res.html);
  ctx.helperImports.add('_tpl');
  ctx.stats.templatesExtracted++;

  if (res.bindings.length === 0) {
    return `${tplId}()`;
  }

  const needsWalk = res.bindings.some((b) => b.path.length > 0);
  if (needsWalk) ctx.helperImports.add('_walk');

  // Pre-resolve and deduplicate all _walk() node pointers BEFORE any _mount() mutates childNodes!
  const pathVars = new Map<string, string>();
  const decls: string[] = [`_r = ${tplId}()`];
  for (const b of res.bindings) {
    if (b.path.length > 0) {
      const key = b.path.join(',');
      if (!pathVars.has(key)) {
        const vName = `_n${pathVars.size}`;
        pathVars.set(key, vName);
        decls.push(`${vName} = _walk(_r, [${key}])`);
      }
    }
  }

  const lines = [`const ${decls.join(', ')};`];
  // Run `_mount(` child insertions BEFORE `_attr(` / `_style(` bindings so elements like `<select>`
  // already have their dynamic `<option>` children mounted before `_attr(el, "value", ...)` sets `.value`!
  const mountLines: string[] = [];
  const otherLines: string[] = [];
  for (const b of res.bindings) {
    const target = b.path.length === 0 ? '_r' : pathVars.get(b.path.join(','))!;
    const stmt = b.code(target);
    if (stmt.startsWith('_mount(')) mountLines.push(stmt);
    else otherLines.push(stmt);
  }
  lines.push(...mountLines, ...otherLines);
  lines.push('return _r;');
  return `(() => { ${lines.join(' ')} })()`;
}

export function compileKansoCore(
  code: string,
  id = 'module.ts',
  sharedSheet: AtomicCssSheet | undefined,
  parseFn: AstParserFn,
  options?: CompileOptions
): CompileResult {
  const emptyStats: CompileStats = {
    templatesExtracted: 0,
    staticNodesEvaporated: 0,
    dynamicSlotsBound: 0,
    atomicRulesGenerated: 0,
  };

  if (!code.includes('@kanso/core')) {
    return { code, map: null, css: '', rules: [], stats: emptyStats, warnings: [], topLevelModels: [], transformed: false };
  }

  const parsed = parseFn(id, code);
  if (parsed.errors.length > 0) {
    return { code, map: null, css: '', rules: [], stats: emptyStats, warnings: [], topLevelModels: [], transformed: false };
  }

  const primAliases = new Map<string, string>();
  const modelAliases = new Set<string>();
  const viewAliases = new Set<string>();
  const matchAliases = new Set<string>();
  const listAliases = new Set<string>();
  const vlistAliases = new Set<string>();
  const dialogAliases = new Set<string>();
  const whenAliases = new Set<string>();
  const forAliases = new Set<string>();
  const keyframesAliases = new Set<string>();
  let insertAfterImportsPos = 0;

  for (const stmt of (parsed.program as AstNode).body) {
    if (stmt.type === 'ImportDeclaration') {
      insertAfterImportsPos = stmt.end;
      if (stmt.source?.value === '@kanso/core') {
        for (const spec of stmt.specifiers ?? []) {
          if (spec.type === 'ImportSpecifier') {
            const importedName = spec.imported?.name ?? spec.imported?.value;
            const localName = spec.local?.name;
            if (importedName && localName) {
              if (importedName in PRIMITIVE_META) primAliases.set(localName, importedName);
              if (importedName === 'model') modelAliases.add(localName);
              if (importedName === 'view') viewAliases.add(localName);
              if (importedName === 'Match') matchAliases.add(localName);
              if (importedName === 'List') listAliases.add(localName);
              if (importedName === 'VirtualList') vlistAliases.add(localName);
              if (importedName === 'Dialog') dialogAliases.add(localName);
              if (importedName === 'When') whenAliases.add(localName);
              if (importedName === 'For') forAliases.add(localName);
              if (importedName === 'keyframes') keyframesAliases.add(localName);
            }
          }
        }
      }
    }
  }

  // Extract STRICTLY module top-level `model(...)` and `Blueprint.create(...)` variable bindings for HMR
  // (never matches function-scoped or component-local `.create()` instances!)
  const topLevelModels: string[] = [];
  const isModelOrCreateInit = (expr: AstNode | null | undefined): boolean => {
    if (!expr || expr.type !== 'CallExpression') return false;
    if (
      expr.callee?.type === 'MemberExpression' &&
      !expr.callee.computed &&
      expr.callee.property?.name === 'create' &&
      expr.callee.object?.type === 'Identifier'
    ) {
      return true;
    }
    let cur: AstNode = expr;
    while (cur.type === 'CallExpression' && cur.callee?.type === 'MemberExpression') {
      cur = cur.callee.object;
    }
    return cur.type === 'CallExpression' && cur.callee?.type === 'Identifier' && modelAliases.has(cur.callee.name);
  };

  for (const stmt of (parsed.program as AstNode).body) {
    const varDecl =
      stmt.type === 'VariableDeclaration'
        ? stmt
        : stmt.type === 'ExportNamedDeclaration' && stmt.declaration?.type === 'VariableDeclaration'
          ? stmt.declaration
          : null;
    if (!varDecl) continue;
    for (const d of varDecl.declarations ?? []) {
      if (d.id?.type === 'Identifier' && isModelOrCreateInit(d.init)) {
        topLevelModels.push(d.id.name);
      }
    }
  }

  if (primAliases.size === 0 && whenAliases.size === 0 && forAliases.size === 0 && keyframesAliases.size === 0) {
    return { code, map: null, css: '', rules: [], stats: emptyStats, warnings: [], topLevelModels, transformed: false };
  }

  const localSheet = sharedSheet ?? new AtomicCssSheet();
  const prevRuleCount = localSheet.sizeCount;
  const ms = new MagicString(code);
  const helperImports = new Set<string>();
  const coreHelperImports = new Set<string>();
  const templates: string[] = [];
  const warnings: CompileWarning[] = [];
  const seenWarnings = new Set<string>();
  const stats: CompileStats = { ...emptyStats };
  const reactiveParams = new Set<string>();
  const inlineableViews = new Map<string, AstNode>();
  const fileLabel = id.replace(/^.*\/src\//, 'src/').split('/').slice(-2).join('/');
  const devSourceLoc = Boolean(options?.devSourceLoc);

  // Build intra-module + cross-module immutable constant map for AOT constant folding!
  const programNode = parsed.program as AstNode;
  const { mutated, shadowed } = collectMutatedAndShadowed(programNode);
  const constMap = new Map<string, StaticConstValue>();

  if (options?.resolveImportedConsts) {
    for (const stmt of programNode.body ?? []) {
      if (stmt.type !== 'ImportDeclaration') continue;
      const srcSpec = stmt.source?.value;
      if (typeof srcSpec !== 'string' || srcSpec === '@kanso/core' || srcSpec.startsWith('@kanso/')) {
        continue;
      }
      const specs: AstNode[] = stmt.specifiers ?? [];
      if (specs.length === 0) continue;
      const importedConsts = options.resolveImportedConsts(srcSpec, id);
      if (!importedConsts) continue;
      for (const sp of specs) {
        if (sp.type === 'ImportSpecifier') {
          const impName = sp.imported?.name ?? sp.imported?.value;
          const locName = sp.local?.name;
          if (
            impName &&
            locName &&
            !mutated.has(locName) &&
            Object.prototype.hasOwnProperty.call(importedConsts, impName)
          ) {
            constMap.set(locName, importedConsts[impName]);
          }
        } else if (sp.type === 'ImportNamespaceSpecifier' && sp.local?.name && !mutated.has(sp.local.name)) {
          constMap.set(sp.local.name, importedConsts);
        }
      }
    }
  }

  const prevConstMap = activeConstMap;
  const prevShadowed = activeShadowed;
  activeConstMap = constMap;
  activeShadowed = null;
  try {
    for (const stmt of programNode.body ?? []) {
      const decl = stmt.type === 'ExportNamedDeclaration' && stmt.declaration ? stmt.declaration : stmt;
      if (decl?.type === 'VariableDeclaration' && decl.kind === 'const') {
        for (const d of decl.declarations ?? []) {
          if (d.id?.type !== 'Identifier' || mutated.has(d.id.name)) continue;
          const initExpr = unwrapTsExpr(d.init);
          // Also fold static `const bob = keyframes('bobName', { ... })` so `.animate(\`${bob} 1s\`)` evaporates!
          if (
            initExpr?.type === 'CallExpression' &&
            initExpr.callee?.type === 'Identifier' &&
            keyframesAliases.has(initExpr.callee.name)
          ) {
            const kArgs: AstNode[] = initExpr.arguments ?? [];
            let kfName: string | null = null;
            const stepsNode = unwrapTsExpr(kArgs.length >= 2 ? kArgs[1] : kArgs[0]);
            if (kArgs.length >= 2) {
              const nLit = getStaticLiteral(kArgs[0]);
              if (nLit.ok) kfName = String(nLit.value);
            }
            if (stepsNode?.type === 'ObjectExpression') {
              let framesBody = '';
              let allStatic = true;
              for (const stopProp of stepsNode.properties ?? []) {
                if (stopProp.type !== 'Property' || stopProp.computed) {
                  allStatic = false;
                  break;
                }
                const stopKey = stopProp.key?.name ?? stopProp.key?.value;
                const declMap = parseStaticObject(stopProp.value);
                if (!stopKey || !declMap) {
                  allStatic = false;
                  break;
                }
                let decls = '';
                for (const [k, v] of Object.entries(declMap)) {
                  decls += `${camelToKebabCss(k)}:${formatStaticCssVal(k, v)};`;
                }
                framesBody += `${stopKey}{${decls}}`;
              }
              if (allStatic && framesBody) {
                if (!kfName) {
                  let h = 5381;
                  for (let i = 0; i < framesBody.length; i++) h = ((h << 5) + h) ^ framesBody.charCodeAt(i);
                  kfName = `kf_${(h >>> 0).toString(36)}`;
                }
                constMap.set(d.id.name, kfName);
                continue;
              }
            }
          }
          const val = extractStaticConstNode(initExpr);
          if (val !== undefined) {
            constMap.set(d.id.name, val);
          }
        }
      }
    }
  } finally {
    activeConstMap = prevConstMap;
    activeShadowed = prevShadowed;
  }

  // Discover 0-arg pure spatial helper functions in the same module for static `<template>` fusion!
  const extractPureViewBody = (fnNode: AstNode | null | undefined): AstNode | null => {
    if (!fnNode || (fnNode.params?.length ?? 0) !== 0) return null;
    let retExpr: AstNode | null = null;
    if (fnNode.body?.type === 'BlockStatement') {
      const stmts: AstNode[] = fnNode.body.body ?? [];
      if (stmts.length === 1 && stmts[0].type === 'ReturnStatement') {
        retExpr = stmts[0].argument ?? null;
      }
    } else if (fnNode.body) {
      retExpr = fnNode.body;
    }
    return retExpr && unwrapChain(retExpr, primAliases) ? retExpr : null;
  };

  for (const stmt of (parsed.program as AstNode).body) {
    const inner = stmt.type === 'ExportNamedDeclaration' && stmt.declaration ? stmt.declaration : stmt;
    if (inner.type === 'FunctionDeclaration' && inner.id?.name) {
      const bodyExpr = extractPureViewBody(inner);
      if (bodyExpr) inlineableViews.set(inner.id.name, bodyExpr);
    } else if (inner.type === 'VariableDeclaration') {
      for (const d of inner.declarations ?? []) {
        if (d.id?.type === 'Identifier' && isFnExpr(d.init)) {
          const bodyExpr = extractPureViewBody(d.init);
          if (bodyExpr) inlineableViews.set(d.id.name, bodyExpr);
        }
      }
    }
  }

  // Collect model parameter names in `view(Model, (m) => ...)` for compile-time lints
  const collectViewParams = (n: AstNode | null | undefined) => {
    if (!n || typeof n !== 'object') return;
    if (Array.isArray(n)) {
      for (const item of n) collectViewParams(item);
      return;
    }
    if (
      n.type === 'CallExpression' &&
      n.callee?.type === 'Identifier' &&
      viewAliases.has(n.callee.name) &&
      n.arguments?.length === 2 &&
      isFnExpr(n.arguments[1])
    ) {
      const firstParam = n.arguments[1].params?.[0];
      if (firstParam?.type === 'Identifier') {
        reactiveParams.add(firstParam.name);
      }
    }
    for (const k of Object.keys(n)) {
      if (k === 'start' || k === 'end' || k === 'type') continue;
      const val = n[k];
      if (val && typeof val === 'object') collectViewParams(val);
    }
  };
  collectViewParams(parsed.program as AstNode);

  // Auto-wrap boolean Match(cond, { then/else }), List(items, ...), and VirtualList({ items }) sources!
  const maybeAutoWrapControlFlow = (
    n: AstNode,
    writer: MagicString,
    baseOffset: number,
    recurse: (child: AstNode | AstNode[] | null | undefined) => void
  ): boolean => {
    if (n.type !== 'CallExpression' || n.callee?.type !== 'Identifier') return false;
    const name = n.callee.name;
    const args: AstNode[] = n.arguments ?? [];

    if (matchAliases.has(name) && args.length >= 2) {
      const srcArg = args[0];
      const brArg = args[1];
      const isBoolBranches =
        brArg?.type === 'ObjectExpression' &&
        (brArg.properties ?? []).some((p: AstNode) => {
          const k = p.key?.name ?? p.key?.value;
          return k === 'then' || k === 'else';
        });
      if (isBoolBranches && srcArg && !isFnExpr(srcArg) && !getStaticLiteral(srcArg).ok) {
        writer.overwrite(
          srcArg.start - baseOffset,
          srcArg.end - baseOffset,
          `() => (${code.slice(srcArg.start, srcArg.end)})`
        );
        recurse(args.slice(1));
        return true;
      }
    }

    if (listAliases.has(name) && args.length >= 3) {
      const itemsArg = args[0];
      if (itemsArg && !isFnExpr(itemsArg)) {
        writer.overwrite(
          itemsArg.start - baseOffset,
          itemsArg.end - baseOffset,
          `() => (${code.slice(itemsArg.start, itemsArg.end)})`
        );
        recurse(args.slice(1));
        return true;
      }
    }

    if (vlistAliases.has(name) && args[0]?.type === 'ObjectExpression') {
      const props: AstNode[] = args[0].properties ?? [];
      let wrapped = false;
      for (const p of props) {
        const k = p.key?.name ?? p.key?.value;
        if (k === 'items' && p.value && !isFnExpr(p.value)) {
          writer.overwrite(
            p.value.start - baseOffset,
            p.value.end - baseOffset,
            `() => (${code.slice(p.value.start, p.value.end)})`
          );
          wrapped = true;
        } else {
          recurse(p.value);
        }
      }
      if (wrapped) return true;
    }

    if (dialogAliases.has(name) && args[0]?.type === 'ObjectExpression') {
      const props: AstNode[] = args[0].properties ?? [];
      let wrapped = false;
      for (const p of props) {
        const k = p.key?.name ?? p.key?.value;
        if (k === 'open' && p.value && !isFnExpr(p.value) && !getStaticLiteral(p.value).ok) {
          writer.overwrite(
            p.value.start - baseOffset,
            p.value.end - baseOffset,
            `() => (${code.slice(p.value.start, p.value.end)})`
          );
          wrapped = true;
        } else {
          recurse(p.value);
        }
      }
      if (wrapped) return true;
    }

    // Conversational `When(cond, thenView, elseView?)` -> evaporates directly into runtime `_Match`!
    if (whenAliases.has(name) && args.length >= 2) {
      helperImports.add('Match as _Match');
      const condArg = args[0];
      const thenArg = args[1];
      const elseArg = args[2];
      const condRaw = code.slice(condArg.start, condArg.end);
      const condGetter = isFnExpr(condArg)
        ? `() => Boolean((${condRaw})())`
        : `() => Boolean(${condRaw})`;
      const loweredThen = rewriteNestedExpr(thenArg);
      const thenFn = isFnExpr(thenArg) ? loweredThen : `() => (${loweredThen})`;
      let branchesSrc = `{ then: ${thenFn}`;
      if (elseArg) {
        const loweredElse = rewriteNestedExpr(elseArg);
        const elseFn = isFnExpr(elseArg) ? loweredElse : `() => (${loweredElse})`;
        branchesSrc += `, else: ${elseFn}`;
      }
      branchesSrc += ' }';
      writer.overwrite(n.start - baseOffset, n.end - baseOffset, `_Match(${condGetter}, ${branchesSrc})`);
      return true;
    }

    // Conversational `For(items, render)` or `For(items, 'key' | keyFn, render)` -> evaporates into runtime `_List`!
    if (forAliases.has(name) && args.length >= 2) {
      helperImports.add('List as _List');
      const itemsArg = args[0];
      const itemsSrc = isFnExpr(itemsArg)
        ? code.slice(itemsArg.start, itemsArg.end)
        : `() => (${code.slice(itemsArg.start, itemsArg.end)})`;
      let keyFnSrc: string;
      let renderSrc: string;
      if (args.length >= 3) {
        const byArg = args[1];
        const byLit = getStaticLiteral(byArg);
        keyFnSrc = byLit.ok
          ? `(_it) => _it[${JSON.stringify(byLit.value)}]`
          : rewriteNestedExpr(byArg);
        renderSrc = rewriteNestedExpr(args[2]);
      } else {
        keyFnSrc = `(_it, _i) => (_it && typeof _it === "object" ? ("id" in _it ? _it.id : "key" in _it ? _it.key : _i) : (_it ?? _i))`;
        renderSrc = rewriteNestedExpr(args[1]);
      }
      writer.overwrite(
        n.start - baseOffset,
        n.end - baseOffset,
        `_List(${itemsSrc}, ${keyFnSrc}, ${renderSrc})`
      );
      return true;
    }

    // Static `keyframes(name?, { from: {...}, to: {...} })` -> evaporates into `@keyframes` in AtomicCssSheet!
    if (keyframesAliases.has(name) && args.length >= 1) {
      let kfName: string | null = null;
      let stepsNode: AstNode | undefined;
      if (args.length >= 2) {
        const nLit = getStaticLiteral(args[0]);
        if (nLit.ok) kfName = String(nLit.value);
        stepsNode = args[1];
      } else {
        stepsNode = args[0];
      }
      if (stepsNode?.type === 'ObjectExpression') {
        let framesBody = '';
        let allStatic = true;
        for (const stopProp of stepsNode.properties ?? []) {
          if (stopProp.type !== 'Property' || stopProp.computed) {
            allStatic = false;
            break;
          }
          const stopKey = stopProp.key?.name ?? stopProp.key?.value;
          const declMap = parseStaticObject(stopProp.value);
          if (!stopKey || !declMap) {
            allStatic = false;
            break;
          }
          let decls = '';
          for (const [k, v] of Object.entries(declMap)) {
            decls += `${camelToKebabCss(k)}:${formatStaticCssVal(k, v)};`;
          }
          framesBody += `${stopKey}{${decls}}`;
        }
        if (allStatic && framesBody) {
          if (!kfName) {
            let h = 5381;
            for (let i = 0; i < framesBody.length; i++) h = ((h << 5) + h) ^ framesBody.charCodeAt(i);
            kfName = `kf_${(h >>> 0).toString(36)}`;
          }
          localSheet.addKeyframes(kfName, framesBody);
          writer.overwrite(n.start - baseOffset, n.end - baseOffset, JSON.stringify(kfName));
          return true;
        }
      }
    }

    return false;
  };

  const rewriteNestedExpr = (exprNode: AstNode): string => {
    const subMs = new MagicString(code.slice(exprNode.start, exprNode.end));
    const offset = exprNode.start;

    const visitSub = (n: AstNode | AstNode[] | null | undefined) => {
      if (!n || typeof n !== 'object') return;
      if (Array.isArray(n)) {
        for (const item of n) visitSub(item);
        return;
      }
      if (n.type === 'CallExpression') {
        if (maybeAutoWrapControlFlow(n, subMs, offset, visitSub)) return;
        const res = lowerElement(n, [], subCtx);
        if (res) {
          subMs.overwrite(n.start - offset, n.end - offset, emitLoweredCall(res, subCtx));
          return;
        }
        // If `n` is a ViewBuilder chain that bailed out to runtime fallback,
        // NEVER lower a partial prefix of `n.callee` (which would return a DOM Node and break outer chained calls)!
        const bailedChain = unwrapChain(n, primAliases);
        if (bailedChain) {
          visitSub(bailedChain.rootArgs);
          for (const st of bailedChain.steps) visitSub(st.args);
          return;
        }
      }
      for (const k of Object.keys(n)) {
        if (k === 'start' || k === 'end' || k === 'type') continue;
        const val = n[k];
        if (val && typeof val === 'object') visitSub(val);
      }
    };

    const subCtx: LowerCtx = {
      source: code,
      fileLabel,
      devSourceLoc,
      sheet: localSheet,
      primAliases,
      inlineableViews,
      inliningStack: new Set(),
      reactiveParams,
      warnings,
      seenWarnings,
      helperImports,
      coreHelperImports,
      templates,
      stats,
      rewriteNestedExpr,
    };

    visitSub(exprNode);
    return subMs.toString();
  };

  const ctx: LowerCtx = {
    source: code,
    fileLabel,
    devSourceLoc,
    sheet: localSheet,
    primAliases,
    inlineableViews,
    inliningStack: new Set(),
    reactiveParams,
    warnings,
    seenWarnings,
    helperImports,
    coreHelperImports,
    templates,
    stats,
    rewriteNestedExpr,
  };

  const visitTop = (n: AstNode | AstNode[] | null | undefined) => {
    if (!n || typeof n !== 'object') return;
    if (Array.isArray(n)) {
      for (const item of n) visitTop(item);
      return;
    }
    if (n.type === 'CallExpression') {
      if (maybeAutoWrapControlFlow(n, ms, 0, visitTop)) return;
      const res = lowerElement(n, [], ctx);
      if (res) {
        ms.overwrite(n.start, n.end, emitLoweredCall(res, ctx));
        return;
      }
      const bailedChain = unwrapChain(n, primAliases);
      if (bailedChain) {
        visitTop(bailedChain.rootArgs);
        for (const st of bailedChain.steps) visitTop(st.args);
        return;
      }
    }
    for (const k of Object.keys(n)) {
      if (k === 'start' || k === 'end' || k === 'type') continue;
      const val = n[k];
      if (val && typeof val === 'object') visitTop(val);
    }
  };

  activeConstMap = constMap;
  activeShadowed = shadowed;
  try {
    visitTop(parsed.program as AstNode);
  } finally {
    activeConstMap = prevConstMap;
    activeShadowed = prevShadowed;
  }

  if (
    templates.length === 0 &&
    helperImports.size === 0 &&
    coreHelperImports.size === 0 &&
    localSheet.sizeCount === prevRuleCount
  ) {
    return { code, map: null, css: '', rules: [], stats: emptyStats, warnings, topLevelModels, transformed: false };
  }

  stats.atomicRulesGenerated = localSheet.sizeCount - prevRuleCount;

  const runtimeImportLine =
    helperImports.size > 0
      ? `\nimport { ${Array.from(helperImports).sort().join(', ')} } from "@kanso/core/runtime";`
      : '';
  const coreImportLine =
    coreHelperImports.size > 0
      ? `\nimport { ${Array.from(coreHelperImports).sort().join(', ')} } from "@kanso/core";`
      : '';
  const tplDecls = templates
    .map((html, i) => `const _t${i} = _tpl(${JSON.stringify(html)});`)
    .join('\n');

  ms.appendLeft(
    insertAfterImportsPos,
    `${runtimeImportLine}${coreImportLine}${tplDecls ? `\n${tplDecls}` : ''}\n`
  );

  const map = ms.generateMap({
    source: id,
    includeContent: true,
    hires: true,
  });

  const rules = Array.from(localSheet.entries());
  return {
    code: ms.toString(),
    map,
    css: localSheet.toCss(),
    rules,
    stats,
    warnings,
    topLevelModels,
    transformed: true,
  };
}
