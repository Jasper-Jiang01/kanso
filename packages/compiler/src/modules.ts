import { analyzeBindings, type AstNode } from './bindings.js';
import { createConstants } from './constants.js';
import type { CompileOptions, StaticConstValue } from './core.js';

type Resolver = NonNullable<CompileOptions['resolveImportedConsts']>;
type Values = Record<string, StaticConstValue>;
export type ModuleEvaluator = (resolve?: Resolver) => Values;

function property(values: Values | null | undefined, key: string) {
  if (values && Object.prototype.hasOwnProperty.call(values, key)) return values[key];
  return undefined;
}

// Parse once, evaluate against a fresh dependency snapshot on each transform.
// Keep only initializers and binding names. No module code is executed.
export function prepareConstants(program: AstNode, id: string): ModuleEvaluator {
  const { mutated, shadowed } = analyzeBindings(program);
  const imports = new Map<string, { source: string; name?: string }>();
  const declarations: [string, AstNode][] = [];
  const exports = new Map<string, { source?: string; name: string }>();
  const stars = new Set<string>();
  let unknownExports = false;
  for (const stmt of program.body) {
    const source = stmt.source?.value;
    if (stmt.importKind === 'type' || stmt.exportKind === 'type') continue;
    if (stmt.type === 'ImportDeclaration') {
      for (const sp of stmt.specifiers) {
        if (sp.importKind === 'type' || mutated.has(sp.local.name)) continue;
        const name = sp.type === 'ImportDefaultSpecifier' ? 'default' : sp.imported?.name ?? sp.imported?.value;
        imports.set(sp.local.name, { source, name });
      }
      continue;
    }
    if (stmt.type === 'ExportAllDeclaration') {
      // An explicit namespace export also masks a star with the same name.
      if (stmt.exported) unknownExports = true;
      else stars.add(source);
      continue;
    }
    if (stmt.type === 'ExportDefaultDeclaration') {
      declarations.push(['default', stmt.declaration]);
      exports.set('default', { name: 'default' });
      continue;
    }
    const named = stmt.type === 'ExportNamedDeclaration';
    if (named) {
      for (const sp of stmt.specifiers) {
        if (sp.exportKind === 'type') continue;
        exports.set(sp.exported.name ?? sp.exported.value, {
          source, name: sp.local.name ?? sp.local.value,
        });
      }
    }
    const decl = named ? stmt.declaration : stmt;
    if (decl?.type === 'VariableDeclaration') {
      for (const d of decl.declarations) {
        if (d.id.type !== 'Identifier') {
          if (named) unknownExports = true;
          continue;
        }
        const name = d.id.name;
        if (named) exports.set(name, { name });
        if (decl.kind === 'const' && !mutated.has(name) && d.init) declarations.push([name, d.init]);
      }
    } else if (named && decl) {
      // Classes, enums and functions can shadow a star without being foldable.
      unknownExports = true;
    }
  }

  return resolve => {
    const result: Values = Object.create(null);
    const locals = new Map<string, StaticConstValue>();
    const dependencies = new Map<string, Values | null | undefined>();
    function load(source: string) {
      if (!dependencies.has(source)) dependencies.set(source, resolve?.(source, id));
      return dependencies.get(source);
    }
    function imported(local: string) {
      const ref = imports.get(local);
      if (!ref) return;
      const values = load(ref.source);
      return ref.name === undefined ? values ?? undefined : property(values, ref.name);
    }
    const { extractStaticConstNode } = createConstants(locals, shadowed, imported);
    for (const [name, init] of declarations) {
      const value = extractStaticConstNode(init);
      if (value !== undefined) locals.set(name, value);
    }
    for (const [key, { source, name }] of exports) {
      const value = source !== undefined ? property(load(source), name) : locals.get(name) ?? imported(name);
      if (value !== undefined) result[key] = value;
    }
    // Without a full ESM linker, multiple stars may be ambiguous even if a
    // second source exports a dynamic binding absent from its constant table.
    if (!unknownExports && stars.size === 1) {
      const values = load(stars.values().next().value!);
      if (values) for (const [key, value] of Object.entries(values)) {
        if (key !== 'default' && !exports.has(key)) result[key] = value;
      }
    }
    return result;
  };
}
