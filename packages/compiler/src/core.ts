import { materialize, type StaticView } from './static-view.js';
import { TemplatePool } from './optimize.js';
import { emitEdits, emitHeader, type EmitContext } from './codegen.js';
import type { Expression, Key, Edit, Fragment } from './ir.js';
import { analyzeBindings, isFnExpr, unwrapTsExpr, type AstNode } from './bindings.js';
import MagicString, { type SourceMap } from 'magic-string';
import { AtomicCssSheet } from './css.js';
import { createConstants } from './constants.js';
import { lowerElement, unwrapChain, PRIMITIVE_META, type LowerCtx } from './element.js';
import { staticKeyframes } from './styles.js';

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

export type StaticConstValue =
  | string
  | number
  | boolean
  | { readonly [key: string]: StaticConstValue };

export interface CompileOptions {
  /** Disable optional IR passes for differential testing. */
  optimize?: boolean;
  devSourceLoc?: boolean;
  resolveImportedView?: (source: string, importer: string, name: string) => StaticView | undefined;
  resolveImportedConsts?: (
    importSource: string,
    importerId: string
  ) => Record<string, StaticConstValue> | null | undefined;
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

  if (![primAliases, whenAliases, forAliases, keyframesAliases, listAliases, vlistAliases, matchAliases, dialogAliases].some(a => a.size)) {
    return { code, map: null, css: '', rules: [], stats: emptyStats, warnings: [], topLevelModels, transformed: false };
  }

  const localSheet = sharedSheet ?? new AtomicCssSheet();
  const prevRuleCount = localSheet.sizeCount;
  const ms = new MagicString(code);
  const helperImports = new Set<string>();
  const coreHelperImports = new Set<string>();
  const templates = new TemplatePool(options?.optimize !== false);
  const warnings: CompileWarning[] = [];
  const seenWarnings = new Set<string>();
  const stats: CompileStats = { ...emptyStats };
  const reactiveParams = new Set<string>();
  const inlineableViews = new Map<string, AstNode>();
  const fileLabel = id.replace(/^.*\/src\//, 'src/').split('/').slice(-2).join('/');
  const devSourceLoc = Boolean(options?.devSourceLoc);

  // Build intra-module + cross-module immutable constant map for AOT constant folding!
  const programNode = parsed.program as AstNode;
  const { mutated, shadowed, name: fresh } = analyzeBindings(programNode);
  const constMap = new Map<string, StaticConstValue>();

  const viewImports = options?.resolveImportedView && options.optimize !== false
    ? new Map<string, { source: string; name: string; end: number }>() : undefined;
  if (options?.resolveImportedConsts || viewImports) {
    for (const stmt of programNode.body ?? []) {
      if (stmt.type !== 'ImportDeclaration' || stmt.importKind === 'type') continue;
      const srcSpec = stmt.source?.value;
      if (typeof srcSpec !== 'string' || srcSpec === '@kanso/core' || srcSpec.startsWith('@kanso/')) {
        continue;
      }
      const specs: AstNode[] = (stmt.specifiers ?? []).filter((sp: AstNode) => sp.importKind !== 'type');
      if (specs.length === 0) continue;
      if (viewImports) {
        for (const sp of specs) {
          const local = sp.local?.name;
          const name = sp.type === 'ImportDefaultSpecifier' ? 'default' : sp.imported?.name ?? sp.imported?.value;
          if (name && local && !mutated.has(local)) viewImports.set(local, { source: srcSpec, name, end: stmt.end });
        }
      }
      const importedConsts = options?.resolveImportedConsts?.(srcSpec, id);
      if (!importedConsts) continue;
      for (const sp of specs) {
        if (sp.type === 'ImportDefaultSpecifier') {
          if (!mutated.has(sp.local.name) && Object.prototype.hasOwnProperty.call(importedConsts, 'default')) {
            constMap.set(sp.local.name, importedConsts.default);
          }
        } else if (sp.type === 'ImportSpecifier') {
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

  const constants = createConstants(constMap, shadowed);
  const { getStaticLiteral, extractStaticConstNode } = constants;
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
          const frames = staticKeyframes(initExpr.arguments, constants);
          if (frames) {
            constMap.set(d.id.name, frames.name);
            continue;
          }
        }
        const val = extractStaticConstNode(initExpr);
        if (val !== undefined) {
          constMap.set(d.id.name, val);
        }
      }
    }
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
    return retExpr && unwrapChain(retExpr, primAliases, shadowed) ? retExpr : null;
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
      !shadowed.has(n.callee) &&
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

  const emit: EmitContext = { fresh, helperImports, coreHelperImports, templates, stats, needsReader: false };
  const expression = (arg: AstNode): Expression => ({
    source: code.slice(arg.start, arg.end),
    accessor: isFnExpr(arg),
  });

  const branch = (arg: AstNode) => ({ ...nested(arg), accessor: isFnExpr(arg) });

  function lowerControlFlow(
    n: AstNode,
    replace: (node: AstNode, replacement: Edit['replacement']) => void,
    recurse: (child: AstNode | AstNode[] | null | undefined) => void
  ): boolean {
    if (n.callee?.type !== 'Identifier' || shadowed.has(n.callee)) return false;
    const name = n.callee.name;
    const args: AstNode[] = n.arguments ?? [];
    const [first, second, third] = args;
    if (whenAliases.has(name) && second) {
      replace(n, {
        kind: 'when', condition: expression(first), then: branch(second),
        otherwise: third && branch(third),
      });
      return true;
    }
    if (forAliases.has(name) && second) {
      let key: Key = { kind: 'implicit' };
      if (third) {
        const lit = getStaticLiteral(second);
        key = lit.ok ? { kind: 'property', value: lit.value }
          : { kind: 'function', expression: nested(second) };
      }
      replace(n, { kind: 'for', items: expression(first), key, render: nested(third ?? second) });
      return true;
    }

    const boolMatch = matchAliases.has(name) && second?.type === 'ObjectExpression' &&
      second.properties.some((p: AstNode) => ['then', 'else'].includes(p.key?.name ?? p.key?.value));
    if (first && !isFnExpr(first) && ((boolMatch && !getStaticLiteral(first).ok) || (listAliases.has(name) && third))) {
      replace(first, { kind: 'reader', value: expression(first) });
      recurse(args.slice(1));
      return true;
    }

    const prop = vlistAliases.has(name) ? 'items' : dialogAliases.has(name) ? 'open' : null;
    if (prop && first?.type === 'ObjectExpression') {
      // Visit every sibling exactly once, even if the source is already a getter.
      for (const p of first.properties) {
        if (!p.computed && (p.key?.name ?? p.key?.value) === prop && p.value &&
            !isFnExpr(p.value) && (prop === 'items' || !getStaticLiteral(p.value).ok)) {
          replace(p.value, { kind: 'reader', value: expression(p.value), shorthand: p.shorthand ? prop : undefined });
        } else {
          recurse(p);
        }
      }
      recurse(args.slice(1));
      return true;
    }

    if (keyframesAliases.has(name)) {
      const frames = staticKeyframes(args, constants);
      if (frames) {
        localSheet.addKeyframes(frames.name, frames.body);
        replace(n, { kind: 'keyframes', name: frames.name });
        return true;
      }
    }
    return false;
  }

  const retained = new Set<string>();
  const resolved = new Map<string, StaticView | undefined>();
  let remainingViews = 32;
  function importedView(local: string) {
    if (!remainingViews) return;
    const ref = viewImports?.get(local);
    if (!ref) return;
    if (!resolved.has(local)) resolved.set(local, options!.resolveImportedView!(ref.source, id, ref.name));
    const view = resolved.get(local);
    if (!view) return;
    // TypeScript strips unused named imports. Preserve initialization and
    // side-effect order at the original import site, including through barrels.
    if (!retained.has(ref.source)) {
      ms.appendLeft(ref.end, `\nimport ${JSON.stringify(ref.source)};`);
      retained.add(ref.source);
    }
    remainingViews--;
    return materialize(view, localSheet, devSourceLoc);
  }

  const ctx: LowerCtx = {
    importedView: viewImports ? importedView : undefined,
    shadowed, source: code, fileLabel, devSourceLoc, sheet: localSheet, primAliases,
    inlineableViews, inliningStack: new Set(), reactiveParams, warnings, seenWarnings, constants, nested,
  };

  function nested(node: AstNode): Fragment {
    return { source: code.slice(node.start, node.end), edits: lower(node, node.start) };
  }

  function lower(root: AstNode, offset: number): Edit[] {
    const edits: Edit[] = [];
    function replace(node: AstNode, replacement: Edit['replacement']) {
      edits.push({ start: node.start - offset, end: node.end - offset, replacement });
    }
    function visit(n: AstNode | AstNode[] | null | undefined): void {
      if (!n || typeof n !== 'object') return;
      if (Array.isArray(n)) {
        for (const item of n) visit(item);
        return;
      }
      if (n.type === 'CallExpression') {
        if (lowerControlFlow(n, replace, visit)) return;
        const element = lowerElement(n, ctx, true);
        if (element) {
          replace(n, element);
          return;
        }
        // Preserve a fallback builder chain as a unit. Lowering a prefix would
        // pass a DOM node to the remaining builder methods.
        const chain = unwrapChain(n, primAliases, shadowed);
        if (chain) {
          visit(chain.rootArgs);
          for (const step of chain.steps) visit(step.args);
          return;
        }
      }
      if (n.type === 'Literal' || n.type === 'TemplateElement' || n.type === 'Identifier') return;
      for (const k in n) {
        const child = n[k];
        if (child && typeof child === 'object' && Object.hasOwn(n, k)) visit(child);
      }
    }
    visit(root);
    return edits;
  }

  emitEdits(ms, lower(programNode, 0), emit);

  if (
    !emit.needsReader &&
    templates.html.length === 0 &&
    helperImports.size === 0 &&
    coreHelperImports.size === 0 &&
    localSheet.sizeCount === prevRuleCount
  ) {
    return { code, map: null, css: '', rules: [], stats: emptyStats, warnings, topLevelModels, transformed: false };
  }

  stats.atomicRulesGenerated = localSheet.sizeCount - prevRuleCount;

  emitHeader(ms, insertAfterImportsPos, emit);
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
