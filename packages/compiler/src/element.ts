import { isFnExpr, unwrapTsExpr, type AstNode } from './bindings.js';
import type { CompileWarning } from './core.js';
import type { AtomicCssSheet, ResponsiveSpec, StateStyleSpec } from './css.js';
import type { Constants } from './constants.js';
import { camelToKebabCss, formatStaticCssVal, UNITLESS_CSS_PROPS } from './styles.js';
import type { Fragment, ElementIR, Expression, Operation } from './ir.js';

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

export const PRIMITIVE_META: Record<string, PrimitiveMeta> = {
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

interface ChainStep {
  name: string;
  args: AstNode[];
}

interface UnwrappedChain {
  primitiveName: string;
  rootArgs: AstNode[];
  steps: ChainStep[];
}

export function unwrapChain(node: AstNode, primAliases: Map<string, string>, shadowed: WeakSet<AstNode>): UnwrappedChain | null {
  if (node.type !== 'CallExpression') return null;
  const steps: ChainStep[] = [];
  let curr: AstNode = node;

  while (curr.type === 'CallExpression') {
    const callee = curr.callee;
    if (callee.type === 'Identifier') {
      if (shadowed.has(callee)) return null;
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

export interface LowerCtx {
  shadowed: WeakSet<AstNode>;
  source: string;
  fileLabel: string;
  devSourceLoc: boolean;
  sheet: AtomicCssSheet;
  primAliases: Map<string, string>;
  importedView?: (name: string) => ElementIR | undefined;
  inlineableViews: Map<string, AstNode>;
  inliningStack: Set<string>;
  reactiveParams: Set<string>;
  warnings: CompileWarning[];
  seenWarnings: Set<string>;
  constants: Constants;
  nested: (node: AstNode) => Fragment;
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

const EVENTS = new Map(Object.entries({
  onPress: 'click', click: 'click', onKeyDown: 'keydown', dblclick: 'dblclick', onDblClick: 'dblclick',
  onBlur: 'blur', onFocus: 'focus', onMouseEnter: 'mouseenter', onMouseLeave: 'mouseleave',
  enter: 'mouseenter', leave: 'mouseleave', onDragStart: 'dragstart', onDragEnd: 'dragend',
  onDragLeave: 'dragleave', onChange: 'change', onSubmit: 'submit', onDragOver: 'dragover', onDrop: 'drop',
}));

export function lowerElement(node: AstNode, ctx: LowerCtx, root = false): ElementIR | null {
  const { getStaticLiteral, parseStaticObject, lookupConstValue } = ctx.constants;
  const chain = unwrapChain(node, ctx.primAliases, ctx.shadowed);
  if (!chain) return null;

  const meta = PRIMITIVE_META[chain.primitiveName];
  if (!meta) return null;
  // Context-restricted HTML tags (`<option>`, `<tr>`, `<td>`, `<th>`) cannot sit bare at `<template>` root
  // across all HTML parsers; only lower them inside their parent `<select>` / `<table>`.
  if (root && meta.isOption) return null;

  let tag = meta.tag;
  const classes = new Set<string>();
  if (meta.baseClass) {
    ctx.sheet.addStatic(meta.baseClass);
    classes.add(meta.baseClass);
  }
  if (meta.extraClass) classes.add(meta.extraClass);

  const attrs = new Map<string, string>();
  if (meta.defaultType) attrs.set('type', meta.defaultType);
  if (ctx.devSourceLoc && root) {
    const { line } = offsetToLineCol(ctx.source, node.start);
    attrs.set('data-k-loc', `${ctx.fileLabel}:${line}`);
  }

  const body: Operation[] = [];
  let dynamicVariant: Expression | undefined;
  const pictureImgAttrs = new Map<string, string>();
  const source = (arg: AstNode) => ctx.source.slice(arg.start, arg.end);
  const expression = (arg: AstNode): Expression => ({ source: source(arg), accessor: isFnExpr(arg) });

  const bindTextArg = (arg: AstNode) => {
    const lit = getStaticLiteral(arg);
    if (lit.ok) {
      body.push({ kind: 'literal', value: String(lit.value) });
    } else {
      body.push({ kind: 'text', value: expression(arg) });
    }
  };

  const appendChildAst = (child: AstNode) => {
    const lit = getStaticLiteral(child);
    if (lit.ok) {
      if (lit.value === false || lit.value === true) return;
      body.push({ kind: 'literal', value: String(lit.value) });
      return;
    }
    const loweredChild = lowerElement(child, ctx);
    if (loweredChild) {
      body.push(loweredChild);
      return;
    }
    if (
      child.type === 'CallExpression' &&
      child.callee?.type === 'Identifier' &&
      (child.arguments?.length ?? 0) === 0 &&
      !ctx.shadowed.has(child.callee) &&
      ctx.inlineableViews.has(child.callee.name) &&
      !ctx.inliningStack.has(child.callee.name)
    ) {
      // Static sub-view template fusion: inline pure 0-arg helper directly into parent `<template>`!
      const fnName = child.callee.name;
      ctx.inliningStack.add(fnName);
      const fused = lowerElement(ctx.inlineableViews.get(fnName)!, ctx);
      ctx.inliningStack.delete(fnName);
      if (fused) {
        body.push(fused);
        return;
      }
    }
    // Only fuse direct zero-arg children in unrestricted flow containers.
    if (ctx.importedView && tag === 'div' && !chain.steps.some(step => step.name === 'as') &&
        child.type === 'CallExpression' && !child.optional && child.arguments.length === 0 &&
        child.callee.type === 'Identifier' && !ctx.shadowed.has(child.callee)) {
      const imported = ctx.importedView(child.callee.name);
      if (imported) {
        body.push(imported);
        return;
      }
    }
    const target = child.type === 'SpreadElement' && child.argument ? child.argument : child;
    body.push({ kind: 'mount', child: ctx.nested(target) });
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
      body.push({ kind: 'attr', name: 'value', value: expression(valArg) });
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
      const sourceAttrs = new Map<string, string>();
      if (item.media) sourceAttrs.set('media', item.media);
      if (item.type) sourceAttrs.set('type', item.type);
      if (item.sizes) sourceAttrs.set('sizes', item.sizes);
      body.push({ kind: 'picturePart', tag: 'source', attrs: sourceAttrs });
      if (item.srcsetStatic !== undefined) {
        sourceAttrs.set('srcset', item.srcsetStatic);
      } else if (item.srcsetNode) {
        const lit = getStaticLiteral(item.srcsetNode);
        if (lit.ok) sourceAttrs.set('srcset', String(lit.value));
        else body.push({ kind: 'attr', target: 'picturePart', name: 'srcset', value: expression(item.srcsetNode) });
      }
    }

    body.push({ kind: 'picturePart', tag: 'img', attrs: pictureImgAttrs });
    const sLit = getStaticLiteral(srcArg);
    if (sLit.ok) {
      pictureImgAttrs.set('src', String(sLit.value));
    } else {
      body.push({ kind: 'attr', target: 'picturePart', name: 'src', value: expression(srcArg) });
    }
  } else if (meta.isSvg && chain.rootArgs[0]) {
    const arg = chain.rootArgs[0];
    const lit = getStaticLiteral(arg);
    if (lit.ok) {
      body.push({ kind: 'svgMarkup', value: String(lit.value) });
    } else {
      body.push({ kind: 'svg', value: expression(arg) });
    }
  } else if (meta.hasTextArg && chain.rootArgs[0]) {
    bindTextArg(chain.rootArgs[0]);
  } else if (meta.hasSrcArg && chain.rootArgs[0]) {
    const arg = chain.rootArgs[0];
    const lit = getStaticLiteral(arg);
    if (lit.ok) {
      attrs.set('src', String(lit.value));
    } else {
      body.push({ kind: 'attr', name: 'src', value: expression(arg) });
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
          const needsPx = !rawKey.startsWith('--') && !UNITLESS_CSS_PROPS.has(rawKey);
          body.push({ kind: 'style', name: rawKey, value: expression(p.value), format: needsPx ? 'cssPx' : 'cssString' });
        }
      }
      continue;
    }

    const event = EVENTS.get(step.name);
    if (event && a0) {
      if (event === 'dragover') hasDragOverStep = true;
      if (event === 'drop') hasDropStep = true;
      const adapter = event === 'change' || event === 'submit' ? event
        : event === 'dragover' || event === 'drop' ? 'prevent' : undefined;
      body.push({ kind: 'event', name: event, handler: source(a0), adapter });
      continue;
    }
    if ((step.name === 'onInput' || step.name === 'ref') && a0) {
      body.push({ kind: step.name === 'onInput' ? 'input' : 'ref', handler: source(a0) });
      continue;
    }
    if (step.name === 'autofocus') {
      const lit = a0 ? getStaticLiteral(a0) : { ok: true as const, value: true };
      if (lit.ok) {
        if (lit.value) {
          attrs.set('autofocus', '');
          body.push({ kind: 'focus' });
        }
      } else if (a0) {
        body.push({ kind: 'focus', condition: expression(a0) });
      }
      continue;
    }
    if (step.name === 'draggable') {
      const lit = a0 ? getStaticLiteral(a0) : { ok: true as const, value: true };
      if (lit.ok) {
        attrs.set('draggable', lit.value ? 'true' : 'false');
      } else if (a0) {
        body.push({ kind: 'draggable', value: expression(a0) });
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
          body.push({ kind: 'style', name: 'border', value: expression(a0) });
        }
      }
      continue;
    }
    if (step.name === 'shadow' && a0) {
      const lit = getStaticLiteral(a0);
      if (lit.ok) {
        classes.add(ctx.sheet.shadow(String(lit.value)));
      } else {
        body.push({ kind: 'style', name: 'boxShadow', value: expression(a0) });
      }
      continue;
    }

    // Potentially reactive modifiers (auto-wrapped into O(1) Signal getters when non-literal!)
    if (step.name === 'tone' && a0) {
      const lit = getStaticLiteral(a0);
      if (lit.ok) {
        classes.add(ctx.sheet.addStatic(`_t_${lit.value}`));
      } else {
        body.push({ kind: 'style', format: 'tone', name: 'color', value: expression(a0) });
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
        dynamicVariant = expression(a0);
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
        body.push({ kind: 'style', name: step.name === 'bg' ? 'background' : 'color', value: expression(a0) });
      }
      continue;
    }
    if (step.name === 'opacity' && a0) {
      const lit = getStaticLiteral(a0);
      if (lit.ok) {
        classes.add(ctx.sheet.opacity(Number(lit.value)));
      } else {
        body.push({ kind: 'style', format: 'string', name: 'opacity', value: expression(a0) });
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
        meta.isPicture &&
        (step.name === 'alt' ||
          step.name === 'srcset' ||
          step.name === 'sizes' ||
          step.name === 'loading' ||
          step.name === 'decoding');
      const targetAttrs = isPicImgAttr ? pictureImgAttrs : attrs;
      const lit = getStaticLiteral(a0);
      if (lit.ok) {
        if (step.name === 'disabled' || step.name === 'checked') {
          if (lit.value) targetAttrs.set(step.name, '');
        } else {
          targetAttrs.set(step.name, String(lit.value));
        }
      } else {
        body.push({ kind: 'attr', name: step.name, target: isPicImgAttr ? 'picturePart' : undefined, value: expression(a0) });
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
        body.push({ kind: 'attr', name: attrName, value: expression(a1) });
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
        body.push({ kind: 'attr', name: 'role', value: expression(a0) });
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
        body.push({ kind: 'attr', name: attrName, value: expression(a1) });
      }
      continue;
    }
    if (step.name === 'on' && a0 && a1) {
      const evLit = getStaticLiteral(a0);
      if (!evLit.ok) return null;
      body.push({ kind: 'event', name: String(evLit.value), handler: ctx.nested(a1) });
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
        body.push({ kind: 'style', name: 'animation', value: expression(a0) });
      }
      continue;
    }
    if (step.name === 'use' && a0) {
      body.push({ kind: 'directive', directive: source(a0), options: a1 ? expression(a1) : undefined });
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
          body.push({ kind: 'style', name: cssProp, value: expression(a0), format: 'size' });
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

  if (hasDropStep && !hasDragOverStep) body.push({ kind: 'allowDrop' });
  if (dynamicVariant) body.push({ kind: 'variant', value: dynamicVariant });

  return { kind: 'element', tag, attrs, classes, body, void: !!meta.void || VOID_TAGS.has(tag) };
}
