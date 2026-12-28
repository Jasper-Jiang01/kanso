import fs from 'node:fs';
import path from 'node:path';
import { prepareModuleConstants, type StaticConstValue } from '@kanso/compiler';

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

    function visit(spec: string, from: string): Table | null {
      const id = sibling(spec, from, watch);
      if (!id) return null;
      if (active.has(id) || active.size > 64) throw new Error('Unresolved constant graph');
      const prior = seen.get(id);
      if (prior) return prior;
      active.add(id);
      try {
        const source = fs.readFileSync(id, 'utf8');
        let entry = cache.get(id);
        if (entry?.source !== source) {
          entry = { source, evaluate: prepareModuleConstants(source, id) };
        }
        cache.delete(id);
        if (cache.size >= 256) cache.delete(cache.keys().next().value!);
        cache.set(id, entry);
        let leaf = true;
        const table = entry.leaf ?? entry.evaluate((child, importer) => {
          leaf = false;
          return visit(child, importer);
        });
        if (leaf) entry.leaf = table;
        seen.set(id, table);
        return table;
      } finally {
        active.delete(id);
      }
    }
    return (spec: string, from: string) => {
      try {
        return visit(spec, from);
      } catch {
        // A cycle, oversized chain or unreadable file falls back to native ESM.
        return null;
      }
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
