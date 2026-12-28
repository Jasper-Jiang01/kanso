// Static template and ordered dynamic bindings shared by both parser front ends.
export interface Binding {
  mount?: boolean;
  path: number[];
  code: (targetVar: string) => string;
}

export interface ElementBuildResult {
  html: string;
  bindings: Binding[];
}

export interface EmitContext {
  fresh: (base: string) => string;
  helperImports: Set<string>;
  templates: string[];
  stats: { templatesExtracted: number };
}

export function emitLoweredCall(res: ElementBuildResult, ctx: EmitContext): string {
  const tplId = ctx.fresh(`_t${ctx.templates.length}`);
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
  const root = ctx.fresh('_r');
  const decls: string[] = [`${root} = ${tplId}()`];
  for (const b of res.bindings) {
    if (b.path.length > 0) {
      const key = b.path.join(',');
      if (!pathVars.has(key)) {
        const vName = ctx.fresh(`_n${pathVars.size}`);
        pathVars.set(key, vName);
        decls.push(`${vName} = ${ctx.fresh('_walk')}(${root}, [${key}])`);
      }
    }
  }

  const lines = [`const ${decls.join(', ')};`];
  // Run `_mount(` child insertions BEFORE `_attr(` / `_style(` bindings so elements like `<select>`
  // already have their dynamic `<option>` children mounted before `_attr(el, "value", ...)` sets `.value`!
  const mountLines: string[] = [];
  const otherLines: string[] = [];
  for (const b of res.bindings) {
    const target = b.path.length === 0 ? root : pathVars.get(b.path.join(','))!;
    const stmt = b.code(target);
    if (b.mount) mountLines.push(stmt);
    else otherLines.push(stmt);
  }
  lines.push(...mountLines, ...otherLines);
  lines.push(`return ${root};`);
  return `(() => { ${lines.join(' ')} })()`;
}
