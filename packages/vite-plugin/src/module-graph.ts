import fs from 'node:fs';
import path from 'node:path';
import { prepareModuleConstants, type StaticView, type StaticConstValue } from '@kanso/compiler';

type Table = Record<string, StaticConstValue>;
type Entry = {
  source: string;
  evaluate: ReturnType<typeof prepareModuleConstants>;
  leaf?: Table;
};

function sibling(spec: string, from: string, watch: (id: string) => void) {
  if (!spec.startsWith('./') && !spec.startsWith('../')) return;
  const file = path.resolve(path.dirname(from), spec);
  if (file.endsWith('.ts')) {
    watch(file);
    return fs.existsSync(file) ? file : undefined;
  }
  // Prefer native JS over TS substitution. Watch higher-priority missing
  // candidates as well, in case a new sibling changes resolution.
  const explicit = file.endsWith('.js');
  const base = explicit ? file.slice(0, -3) : file;
  for (const name of explicit ? [base] : [base, path.resolve(base, 'index')]) {
    for (const ext of explicit ? ['.js', '.ts'] : ['.mjs', '.js', '.ts']) {
      const id = name + ext;
      watch(id);
      if (fs.existsSync(id)) return ext === '.ts' ? id : undefined;
    }
  }
  return undefined;
}

// Parsed summaries survive edits. Computed tables involving other modules
// live for one transform, so a changed leaf can never reuse a stale parent.
export function createModuleGraph() {
  const cache = new Map<string, Entry>();
  const imports = new Map<string, Set<string>>();
  const consumers = new Map<string, Set<string>>();

  function forget(root: string) {
    for (const id of imports.get(root) ?? []) {
      const users = consumers.get(id);
      users?.delete(root);
      if (!users?.size) consumers.delete(id);
    }
    imports.delete(root);
  }

  function resolver(root: string) {
    const active = new Set([root]);
    const seen = new Map<string, Table>();
    const dependencies = new Set<string>();
    imports.set(root, dependencies);
    function watch(id: string) {
      if (root === id || dependencies.has(id)) return;
      dependencies.add(id);
      let users = consumers.get(id);
      if (!users) consumers.set(id, users = new Set());
      users.add(root);
    }

    const files = new Map<string, Entry>();
    function visit<T>(spec: string, from: string, use: (entry: Entry, id: string) => T): T | undefined {
      const id = sibling(spec, from, watch);
      if (!id) return;
      if (active.has(id) || active.size > 64) throw new Error('Unresolved dependency graph');
      active.add(id);
      try {
        let entry = files.get(id);
        if (!entry) {
          const source = fs.readFileSync(id, 'utf8');
          entry = cache.get(id);
          if (entry?.source !== source) entry = { source, evaluate: prepareModuleConstants(source, id) };
          cache.delete(id);
          if (cache.size >= 256) cache.delete(cache.keys().next().value!);
          cache.set(id, entry);
          files.set(id, entry);
        }
        return use(entry, id);
      } finally {
        active.delete(id);
      }
    }

    function constants(spec: string, from: string): Table | undefined {
      return visit(spec, from, (entry, id) => {
        const prior = entry.leaf ?? seen.get(id);
        if (prior) return prior;
        let leaf = true;
        const table = entry.evaluate((child, importer) => {
          leaf = false;
          return constants(child, importer);
        });
        if (leaf) entry.leaf = table;
        seen.set(id, table);
        return table;
      });
    }
    function view(spec: string, from: string, name: string): StaticView | undefined {
      return visit(spec, from, entry => entry.evaluate.view(name, constants, view));
    }
    // Keep failures scoped to a top-level lookup. Never publish a partially
    // evaluated view after an unreadable file, cycle or depth limit.
    return {
      resolveImportedConsts(spec: string, from: string) {
        try { return constants(spec, from); } catch { return undefined; }
      },
      resolveImportedView(spec: string, from: string, name: string) {
        try { return view(spec, from, name); } catch { return undefined; }
      },
    };
  }

  return {
    resolver, forget,
    invalidate(id: string) {
      cache.delete(id);
      return consumers.get(id);
    },
    clear() {
      imports.clear();
      cache.clear();
      consumers.clear();
    },
  };
}
