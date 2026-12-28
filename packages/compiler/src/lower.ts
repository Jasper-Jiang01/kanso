import { parseSync } from 'oxc-parser';
import MagicString from 'magic-string';
import { AtomicCssSheet } from './css.js';

export interface CompileStats {
  templatesExtracted: number;
  staticNodesEvaporated: number;
  dynamicSlotsBound: number;
  atomicRulesGenerated: number;
}

export interface CompileResult {
  code: string;
  css: string;
  rules: Array<[string, string]>;
  stats: CompileStats;
  transformed: boolean;
}

interface AstNode {
  type: string;
  start: number;
  end: number;
  [key: string]: any;
}

interface PrimitiveMeta {
  tag: string;
  baseClass: string;
  extraClass?: string;
  void?: boolean;
  hasTextArg?: boolean;
  hasSrcArg?: boolean;
}

const PRIMITIVE_META: Record<string, PrimitiveMeta> = {
  Column: { tag: 'div', baseClass: '_col' },
  Row: { tag: 'div', baseClass: '_row' },
  Stack: { tag: 'div', baseClass: '_stack', extraClass: 'k-stack' },
  Grid: { tag: 'div', baseClass: '_grid' },
  Box: { tag: 'div', baseClass: '_box' },
  Text: { tag: 'p', baseClass: '_text', hasTextArg: true },
  Badge: { tag: 'span', baseClass: '_badge', hasTextArg: true },
  Button: { tag: 'button', baseClass: '_btn', extraClass: 'k-btn', hasTextArg: true },
  Input: { tag: 'input', baseClass: '_input', extraClass: 'k-input', void: true },
  Image: { tag: 'img', baseClass: '_img', void: true, hasSrcArg: true },
  Divider: { tag: 'hr', baseClass: '_hr', void: true },
};

const VOID_TAGS = new Set(['input', 'img', 'hr', 'br']);

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function escapeAttr(str: string): string {
  return escapeHtml(str).replace(/"/g, '&quot;');
}

function getStaticLiteral(node: AstNode | null | undefined): { ok: true; value: string | number | boolean } | { ok: false } {
  if (!node) return { ok: false };
  if (node.type === 'StringLiteral' || node.type === 'Literal') {
    if (typeof node.value === 'string' || typeof node.value === 'number' || typeof node.value === 'boolean') {
      return { ok: true, value: node.value };
    }
  }
  if (node.type === 'NumericLiteral' || node.type === 'BooleanLiteral') {
    return { ok: true, value: node.value };
  }
  if (
    node.type === 'UnaryExpression' &&
    node.operator === '-' &&
    node.argument &&
    (node.argument.type === 'NumericLiteral' || (node.argument.type === 'Literal' && typeof node.argument.value === 'number'))
  ) {
    return { ok: true, value: -node.argument.value };
  }
  if (node.type === 'TemplateLiteral' && node.expressions?.length === 0 && node.quasis?.length === 1) {
    return { ok: true, value: node.quasis[0].value.cooked ?? node.quasis[0].value.raw };
  }
  return { ok: false };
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
  primitiveName: string; // canonical name e.g. 'Column'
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

interface LowerCtx {
  source: string;
  sheet: AtomicCssSheet;
  primAliases: Map<string, string>;
  helperImports: Set<string>;
  templates: string[];
  stats: CompileStats;
  /** Rewritten source for nested dynamic subtrees (like Match/List callbacks) */
  rewriteNestedExpr: (node: AstNode) => string;
}

interface ElementBuildResult {
  html: string;
  bindings: Binding[];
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

  let tag = meta.tag;
  const classes = new Set<string>();
  ctx.sheet.addStatic(meta.baseClass);
  classes.add(meta.baseClass);
  if (meta.extraClass) classes.add(meta.extraClass);

  const attrs = new Map<string, string>();
  const bindings: Binding[] = [];
  const childNodesHtml: string[] = [];
  let childIndex = 0;

  // Handle root args
  if (meta.hasTextArg && chain.rootArgs[0]) {
    const arg = chain.rootArgs[0];
    const lit = getStaticLiteral(arg);
    if (lit.ok) {
      childNodesHtml.push(escapeHtml(String(lit.value)));
      childIndex++;
    } else {
      // Single space placeholder text node so _walk reaches a real Text node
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
  } else if (chain.rootArgs[0]?.type === 'ObjectExpression') {
    for (const prop of chain.rootArgs[0].properties ?? []) {
      if (prop.type !== 'Property' || prop.computed) return null;
      const key = prop.key?.name ?? prop.key?.value;
      const lit = getStaticLiteral(prop.value);
      if (!lit.ok) return null;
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
        default:
          return null;
      }
    }
  }

  // Handle modifier chain
  for (const step of chain.steps) {
    const a0 = step.args[0];
    const a1 = step.args[1];

    if (step.name === 'children') {
      for (const child of step.args) {
        const lit = getStaticLiteral(child);
        if (lit.ok) {
          if (lit.value === false || lit.value === true) continue;
          childNodesHtml.push(escapeHtml(String(lit.value)));
          childIndex++;
          continue;
        }
        const loweredChild = lowerElement(child, [...path, childIndex], ctx);
        if (loweredChild) {
          childNodesHtml.push(loweredChild.html);
          bindings.push(...loweredChild.bindings);
          childIndex++;
        } else {
          // Opaque / control-flow child (Match, List, nested view, expression)
          childNodesHtml.push('<!---->');
          const anchorPath = [...path, childIndex];
          childIndex++;
          ctx.helperImports.add('_mount');
          const exprSrc = ctx.rewriteNestedExpr(child);
          bindings.push({
            path: anchorPath,
            code: (t) => `_mount(${t}, ${exprSrc});`,
          });
          ctx.stats.dynamicSlotsBound++;
        }
      }
      continue;
    }

    // Event handlers
    if (step.name === 'onPress' && a0) {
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
      ctx.helperImports.add('_on');
      const fnSrc = ctx.source.slice(a0.start, a0.end);
      bindings.push({
        path,
        code: (t) => `_on(${t}, "input", (_e) => (${fnSrc})(_e.target.value, _e));`,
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

    // Potentially reactive modifiers
    if (step.name === 'tone' && a0) {
      const lit = getStaticLiteral(a0);
      if (lit.ok) {
        classes.add(ctx.sheet.addStatic(`_t_${lit.value}`));
      } else {
        ctx.helperImports.add('_style');
        const exprSrc = ctx.source.slice(a0.start, a0.end);
        bindings.push({
          path,
          code: (t) =>
            `_style(${t}, "color", () => { const _v = (${exprSrc})(); return _v === "default" ? "var(--k-text)" : "var(--k-" + _v + ")"; });`,
        });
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
        const exprSrc = ctx.source.slice(a0.start, a0.end);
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
        const exprSrc = ctx.source.slice(a0.start, a0.end);
        bindings.push({
          path,
          code: (t) => `_style(${t}, "opacity", () => String((${exprSrc})()));`,
        });
        ctx.stats.dynamicSlotsBound++;
      }
      continue;
    }
    if ((step.name === 'value' || step.name === 'disabled') && a0) {
      const lit = getStaticLiteral(a0);
      if (lit.ok) {
        if (step.name === 'disabled') {
          if (lit.value) attrs.set('disabled', '');
        } else {
          attrs.set('value', String(lit.value));
        }
      } else {
        ctx.helperImports.add('_attr');
        const exprSrc = ctx.source.slice(a0.start, a0.end);
        bindings.push({
          path,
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
        const exprSrc = ctx.source.slice(a1.start, a1.end);
        bindings.push({
          path,
          code: (t) => `_attr(${t}, "${attrName}", ${exprSrc});`,
        });
        ctx.stats.dynamicSlotsBound++;
      }
      continue;
    }

    // Static-only modifiers
    const lit = getStaticLiteral(a0);
    switch (step.name) {
      case 'as':
        if (!lit.ok) return null;
        tag = String(lit.value);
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
        // Unknown modifier — fall back cleanly to runtime builder
        return null;
    }
  }

  let attrStr = '';
  if (classes.size > 0) {
    attrStr += ` class="${Array.from(classes).join(' ')}"`;
  }
  for (const [k, v] of attrs) {
    attrStr += v === '' ? ` ${k}` : ` ${k}="${escapeAttr(v)}"`;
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

  const lines = [`const _r = ${tplId}();`];
  for (const b of res.bindings) {
    const target = b.path.length === 0 ? '_r' : `_walk(_r, [${b.path.join(',')}])`;
    lines.push(b.code(target));
  }
  lines.push('return _r;');
  return `(() => { ${lines.join(' ')} })()`;
}

export function compileKanso(
  code: string,
  id = 'module.ts',
  sharedSheet?: AtomicCssSheet
): CompileResult {
  const emptyStats: CompileStats = {
    templatesExtracted: 0,
    staticNodesEvaporated: 0,
    dynamicSlotsBound: 0,
    atomicRulesGenerated: 0,
  };

  // Fast skip when file doesn't import @kanso/core
  if (!code.includes('@kanso/core')) {
    return { code, css: '', rules: [], stats: emptyStats, transformed: false };
  }

  const parsed = parseSync(id, code);
  if (parsed.errors.length > 0) {
    return { code, css: '', rules: [], stats: emptyStats, transformed: false };
  }

  const primAliases = new Map<string, string>();
  let insertAfterImportsPos = 0;

  for (const stmt of (parsed.program as AstNode).body) {
    if (stmt.type === 'ImportDeclaration') {
      insertAfterImportsPos = stmt.end;
      if (stmt.source?.value === '@kanso/core') {
        for (const spec of stmt.specifiers ?? []) {
          if (spec.type === 'ImportSpecifier') {
            const importedName = spec.imported?.name ?? spec.imported?.value;
            const localName = spec.local?.name;
            if (importedName && localName && importedName in PRIMITIVE_META) {
              primAliases.set(localName, importedName);
            }
          }
        }
      }
    }
  }

  if (primAliases.size === 0) {
    return { code, css: '', rules: [], stats: emptyStats, transformed: false };
  }

  const localSheet = sharedSheet ?? new AtomicCssSheet();
  const prevRuleCount = localSheet.sizeCount;
  const ms = new MagicString(code);
  const helperImports = new Set<string>();
  const templates: string[] = [];
  const stats: CompileStats = { ...emptyStats };

  const rewriteNestedExpr = (exprNode: AstNode): string => {
    const subMs = new MagicString(code.slice(exprNode.start, exprNode.end));
    const offset = exprNode.start;

    const visitSub = (n: AstNode | null | undefined) => {
      if (!n || typeof n !== 'object') return;
      if (Array.isArray(n)) {
        for (const item of n) visitSub(item);
        return;
      }
      if (n.type === 'CallExpression') {
        const res = lowerElement(n, [], subCtx);
        if (res) {
          subMs.overwrite(n.start - offset, n.end - offset, emitLoweredCall(res, subCtx));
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
      sheet: localSheet,
      primAliases,
      helperImports,
      templates,
      stats,
      rewriteNestedExpr,
    };

    visitSub(exprNode);
    return subMs.toString();
  };

  const ctx: LowerCtx = {
    source: code,
    sheet: localSheet,
    primAliases,
    helperImports,
    templates,
    stats,
    rewriteNestedExpr,
  };

  const visitTop = (n: AstNode | null | undefined) => {
    if (!n || typeof n !== 'object') return;
    if (Array.isArray(n)) {
      for (const item of n) visitTop(item);
      return;
    }
    if (n.type === 'CallExpression') {
      const res = lowerElement(n, [], ctx);
      if (res) {
        ms.overwrite(n.start, n.end, emitLoweredCall(res, ctx));
        return;
      }
    }
    for (const k of Object.keys(n)) {
      if (k === 'start' || k === 'end' || k === 'type') continue;
      const val = n[k];
      if (val && typeof val === 'object') visitTop(val);
    }
  };

  visitTop(parsed.program as AstNode);

  if (templates.length === 0) {
    return { code, css: '', rules: [], stats: emptyStats, transformed: false };
  }

  stats.atomicRulesGenerated = localSheet.sizeCount - prevRuleCount;

  const runtimeImportLine = `\nimport { ${Array.from(helperImports).sort().join(', ')} } from "@kanso/core/runtime";`;
  const tplDecls = templates
    .map((html, i) => `const _t${i} = _tpl(${JSON.stringify(html)});`)
    .join('\n');

  ms.appendLeft(insertAfterImportsPos, `${runtimeImportLine}\n${tplDecls}\n`);

  const rules = Array.from(localSheet.entries());
  return {
    code: ms.toString(),
    css: localSheet.toCss(),
    rules,
    stats,
    transformed: true,
  };
}
