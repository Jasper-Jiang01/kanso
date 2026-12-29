import { mergeLiterals, planWalks, type TemplatePool } from './optimize.js';
import MagicString from 'magic-string';
import { planTemplate } from './template.js';
import type { Binding, Branch, ControlFlow, Edit, Expression, Fragment, TemplatePlan } from './ir.js';
import type { CompileStats } from './core.js';

export interface EmitContext {
  fresh: (base: string) => string;
  helperImports: Set<string>;
  coreHelperImports: Set<string>;
  templates: TemplatePool;
  stats: CompileStats;
  needsReader: boolean;
}

function getter(expr: Expression): string {
  return expr.accessor ? expr.source : `() => (${expr.source})`;
}

function read(expr: Expression): string {
  return expr.accessor ? `(${expr.source})()` : `(${expr.source})`;
}

export function emitEdits(writer: MagicString, edits: Edit[], ctx: EmitContext): void {
  for (const { start, end, replacement } of edits) {
    let code: string;
    switch (replacement.kind) {
      case 'element':
        if (ctx.templates.enabled) mergeLiterals(replacement);
        code = emitTemplate(planTemplate(replacement), ctx);
        break;
      case 'keyframes':
        code = JSON.stringify(replacement.name);
        break;
      default:
        code = emitControlFlow(replacement, ctx);
    }
    writer.overwrite(start, end, code);
  }
}

function emitFragment(fragment: Fragment, ctx: EmitContext): string {
  if (!fragment.edits.length) return fragment.source;
  const writer = new MagicString(fragment.source);
  emitEdits(writer, fragment.edits, ctx);
  return writer.toString();
}

function emitControlFlow(flow: ControlFlow, ctx: EmitContext): string {
  const reader = (expr: Expression | Branch) => {
    const source = 'edits' in expr ? emitFragment(expr, ctx) : expr.source;
    if (expr.accessor) return source;
    ctx.needsReader = true;
    return `${ctx.fresh('_read')}(() => (${source}))`;
  };
  switch (flow.kind) {
    case 'reader':
      return (flow.shorthand ? flow.shorthand + ': ' : '') + reader(flow.value);
    case 'when': {
      ctx.helperImports.add('Match as _Match');
      const then = reader(flow.then);
      const other = flow.otherwise ? `, else: ${reader(flow.otherwise)}` : '';
      return `${ctx.fresh('_Match')}(${reader(flow.condition)}, { then: ${then}${other} })`;
    }
    case 'for': {
      ctx.helperImports.add('List as _List');
      const key = flow.key.kind === 'function' ? emitFragment(flow.key.expression, ctx)
        : flow.key.kind === 'property' ? `(_it) => _it[${JSON.stringify(flow.key.value)}]`
        : `(_it, _i) => (_it && typeof _it === "object" ? ("id" in _it ? _it.id : "key" in _it ? _it.key : _i) : (_it ?? _i))`;
      return `${ctx.fresh('_List')}(${reader(flow.items)}, ${key}, ${emitFragment(flow.render, ctx)})`;
    }
  }
}

function styleGetter(b: Extract<Binding, {kind: 'style'}>, v: string): string {
  switch (b.format) {
    case 'tone':
      return `() => { const ${v} = (${getter(b.value)})(); return ${v} === "default" ? "var(--k-text)" : "var(--k-" + ${v} + ")"; }`;
    case 'string':
      return `() => String((${getter(b.value)})())`;
    case 'cssString':
      return `() => String(${read(b.value)})`;
    case 'size':
    case 'cssPx': {
      const nonzero = b.format === 'cssPx' ? ` && ${v} !== 0` : '';
      return `() => { const ${v} = ${read(b.value)}; return typeof ${v} === "number"${nonzero} ? ${v} + "px" : String(${v}); }`;
    }
    default:
      return getter(b.value);
  }
}

function emitBinding(b: Binding, t: string, ctx: EmitContext): string {
  const helper = (name: string) => {
    ctx.helperImports.add(name);
    return ctx.fresh(name);
  };
  switch (b.kind) {
    case 'text': return `${helper('_text')}(${t}, ${getter(b.value)});`;
    case 'mount': return `${helper('_mount')}(${t}, () => (${emitFragment(b.child, ctx)}), true);`;
    case 'attr': return `${helper('_attr')}(${t}, ${JSON.stringify(b.name)}, ${getter(b.value)});`;
    case 'draggable': return `${helper('_attr')}(${t}, "draggable", () => (${read(b.value)} ? "true" : "false"));`;
    case 'svg': return `${helper('createEffect')}(() => { ${t}.innerHTML = String((${getter(b.value)})()); });`;
    case 'style': return `${helper('_style')}(${t}, ${JSON.stringify(b.name)}, ${styleGetter(b, ctx.fresh('_v'))});`;
    case 'input': return `${helper('_input')}(${t}, ${b.handler});`;
    case 'ref': return `(${b.handler})(${t});`;
    case 'focus': return (b.condition ? `if (${read(b.condition)}) ` : '') + `queueMicrotask(() => ${t}.focus?.());`;
    case 'directive':
      ctx.coreHelperImports.add('_use');
      return `${ctx.fresh('_use')}(${t}, ${b.directive}${b.options ? ', ' + getter(b.options) : ''});`;
    case 'variant': {
      const k = ctx.fresh('_k');
      return `for (const ${k} of ["primary","secondary","ghost","danger"]) ${helper('_class')}(${t}, "_v_" + ${k}, () => (${getter(b.value)})() === ${k});`;
    }
    case 'allowDrop': {
      const e = ctx.fresh('_e');
      return `${helper('_on')}(${t}, "dragover", (${e}) => ${e}.preventDefault());`;
    }
    case 'event': {
      const e = ctx.fresh('_e');
      const el = ctx.fresh('_el');
      let fn = typeof b.handler === 'string' ? b.handler : emitFragment(b.handler, ctx);
      switch (b.adapter) {
        case 'change':
          fn = `(${e}) => { const ${el} = ${e}.target; (${fn})(${el}.value, Boolean(${el}.checked), ${e}); }`;
          break;
        case 'submit':
          fn = `(${e}) => { ${e}.preventDefault(); (${fn})(new FormData(${e}.currentTarget), ${e}); }`;
          break;
        case 'prevent':
          fn = `(${e}) => { ${e}.preventDefault(); (${fn})(${e}); }`;
      }
      return `${helper('_on')}(${t}, ${JSON.stringify(b.name)}, ${fn});`;
    }
  }
}

function emitTemplate(plan: TemplatePlan, ctx: EmitContext): string {
  function register(): string {
    const id = ctx.fresh(`_t${ctx.templates.register(plan.html)}`);
    ctx.helperImports.add('_tpl');
    ctx.stats.templatesExtracted = ctx.templates.html.length;
    ctx.stats.staticNodesEvaporated += plan.nodes;
    ctx.stats.dynamicSlotsBound += plan.bindings.length;
    return `${id}()`;
  }
  if (!plan.bindings.length) return register();

  // Resolve every node before the first insertion. Mount options before
  // applying select.value. Retain source order within each group.
  const root = ctx.fresh('_r');
  const paths = new Map<string, string>();
  const declarations: string[] = [];
  const mounts: string[] = [];
  const effects: string[] = [];
  for (const { path, binding } of plan.bindings) {
    let target = root;
    if (path.length) {
      const key = path.join(',');
      const cached = paths.get(key);
      if (cached) {
        target = cached;
      } else {
        ctx.helperImports.add('_walk');
        target = ctx.fresh(`_n${paths.size}`);
        paths.set(key, target);
      }
    }
    const group = binding.kind === 'mount' ? mounts : effects;
    group.push(emitBinding(binding, target, ctx));
  }
  // Children are emitted first, keeping template IDs stable.
  declarations.push(`${root} = ${register()}`);
  for (const { target, from, suffix } of planWalks(paths, root, ctx.templates.enabled)) {
    declarations.push(`${target} = ${ctx.fresh('_walk')}(${from}, [${suffix}])`);
  }
  const lines = [`const ${declarations.join(', ')};`, ...mounts, ...effects, `return ${root};`];
  return `(() => { ${lines.join(' ')} })()`;
}

export function emitHeader(writer: MagicString, offset: number, emit: EmitContext) {
  const { fresh, helperImports, coreHelperImports, templates } = emit;
  const importSpec = (spec: string) => {
    const [symbol, local = symbol] = spec.split(' as ');
    const alias = fresh(local);
    return alias === symbol ? symbol : `${symbol} as ${alias}`;
  };
  const runtimeImportLine =
    helperImports.size > 0
      ? `\nimport { ${Array.from(helperImports).sort().map(importSpec).join(', ')} } from "@kanso/core/runtime";`
      : '';
  const coreImportLine =
    coreHelperImports.size > 0
      ? `\nimport { ${Array.from(coreHelperImports).sort().map(importSpec).join(', ')} } from "@kanso/core";`
      : '';
  const reader = emit.needsReader
    ? `\nconst ${fresh('_read')} = get => () => { const v = get(); return typeof v === "function" ? v() : v; };`
    : '';
  const tplDecls = templates.html
    .map((html, i) => `const ${fresh('_t' + i)} = ${fresh('_tpl')}(${JSON.stringify(html)});`)
    .join('\n');

  writer.appendLeft(
    offset,
    `${runtimeImportLine}${coreImportLine}${reader}${tplDecls ? `\n${tplDecls}` : ''}\n`
  );
}
