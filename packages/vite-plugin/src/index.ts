/// <reference path="../virtual.d.ts" />
import fs from 'node:fs';
import path from 'node:path';
import type { Plugin, ViteDevServer } from 'vite';
import {
  AtomicCssSheet,
  BASE_ATOMIC_CSS,
  compileKanso,
  createIncrementalCompiler,
  extractModuleConstants,
  formatAtomicRule,
  type CompileStats,
  type StaticConstValue,
} from '@kanso/compiler';

const VIRTUAL_CSS_ID = 'virtual:kanso.css';
const RESOLVED_CSS_PREFIX = '\0virtual:kanso-css:';
const BASE_CSS_MODULE_ID = `${RESOLVED_CSS_PREFIX}base.css`;
const VIRTUAL_STATS_ID = 'virtual:kanso-stats';
const RESOLVED_STATS_ID = '\0virtual:kanso-stats';

function buildModelHmrRelay(bindingNames: string[], isMountEntry: boolean): string {
  const lines: string[] = ['if (import.meta.hot) {'];

  if (bindingNames.length > 0) {
    const mapLiteral = `{ ${bindingNames.join(', ')} }`;
    lines.push(
      `  const __km = ${mapLiteral} as Record<string, Record<string, unknown>>;`,
      `  const __kp = import.meta.hot.data?.__kansoModels as Record<string, Record<string, unknown>> | undefined;`,
      `  if (__kp) {`,
      `    for (const [__n, __inst] of Object.entries(__km)) {`,
      `      const __s = __kp[__n];`,
      `      if (!__s || !__inst) continue;`,
      `      for (const [__k, __v] of Object.entries(__s)) {`,
      `        const __d = Object.getOwnPropertyDescriptor(__inst, __k);`,
      `        if (__d?.set) __inst[__k] = __v;`,
      `      }`,
      `    }`,
      `  }`,
      `  import.meta.hot.dispose((__data: Record<string, unknown>) => {`,
      `    const __next: Record<string, Record<string, unknown>> = {};`,
      `    for (const [__n, __inst] of Object.entries(__km)) {`,
      `      if (!__inst) continue;`,
      `      const __snap: Record<string, unknown> = {};`,
      `      for (const __k of Object.keys(__inst)) {`,
      `        const __d = Object.getOwnPropertyDescriptor(__inst, __k);`,
      `        if (__d?.get && __d?.set && typeof __inst[__k] !== 'function') __snap[__k] = __inst[__k];`,
      `      }`,
      `      __next[__n] = __snap;`,
      `      if (typeof (__inst as { dispose?: () => void }).dispose === 'function') {`,
      `        (__inst as { dispose: () => void }).dispose();`,
      `      }`,
      `    }`,
      `    __data.__kansoModels = __next;`,
      `  });`
    );
  }

  if (isMountEntry) {
    lines.push(`  import.meta.hot.accept();`);
  }

  lines.push('}');
  return `\n${lines.join('\n')}\n`;
}

export function kansoPlugin(): Plugin {
  const sheet = new AtomicCssSheet();
  const emittedKeys = new Set<string>();
  const cssChunks = new Map<string, string>();
  const perFileStats = new Map<string, CompileStats>();
  const compiler = createIncrementalCompiler();
  const imports = new Map<string, Set<string>>();
  const constCache = new Map<string, { source: string; consts: Record<string, StaticConstValue> }>();
  const constImporters = new Map<string, Set<string>>();
  let chunkSeq = 0;
  let sampleSnippet = '';
  let isServe = false;
  let server: ViteDevServer | null = null;

  function forgetImports(id: string) {
    for (const file of imports.get(id) ?? []) {
      const users = constImporters.get(file);
      users?.delete(id);
      if (!users?.size) constImporters.delete(file);
    }
    imports.delete(id);
  }

  const resolveTsSibling = (specifier: string, importerId: string): string | null => {
    if (!specifier.startsWith('.')) return null;
    const baseDir = path.dirname(importerId);
    const stripped = specifier.replace(/\.(?:js|mjs|ts|mts)$/, '');
    const candidates = [
      path.resolve(baseDir, specifier),
      path.resolve(baseDir, `${stripped}.ts`),
      path.resolve(baseDir, `${stripped}/index.ts`),
    ];
    for (const cand of candidates) {
      if (cand.endsWith('.ts') && fs.existsSync(cand)) return cand;
    }
    return null;
  };

  const resolveImportedConsts = (
    specifier: string,
    importerId: string
  ): Record<string, StaticConstValue> | null => {
    const resolved = resolveTsSibling(specifier, importerId);
    if (!resolved) return null;
    try {
      let deps = imports.get(importerId);
      if (!deps) imports.set(importerId, deps = new Set());
      deps.add(resolved);
      let dependents = constImporters.get(resolved);
      if (!dependents) {
        dependents = new Set();
        constImporters.set(resolved, dependents);
      }
      dependents.add(importerId);

      const hit = constCache.get(resolved);
      // Sources may be replaced while preserving the filesystem timestamp.
      const src = fs.readFileSync(resolved, 'utf8');
      if (hit?.source === src) return hit.consts;
      const consts = extractModuleConstants(src, resolved);
      constCache.set(resolved, { source: src, consts });
      return consts;
    } catch {
      return null;
    }
  };

  const getTotals = () => {
    let templatesExtracted = 0;
    let staticNodesEvaporated = 0;
    let dynamicSlotsBound = 0;
    for (const s of perFileStats.values()) {
      templatesExtracted += s.templatesExtracted;
      staticNodesEvaporated += s.staticNodesEvaporated;
      dynamicSlotsBound += s.dynamicSlotsBound;
    }
    return {
      filesTransformed: perFileStats.size,
      templatesExtracted,
      staticNodesEvaporated,
      dynamicSlotsBound,
      atomicRulesGenerated: sheet.sizeCount,
      sampleSnippet,
    };
  };

  return {
    name: 'kanso-aot-compiler',
    enforce: 'pre',

    configResolved(config) {
      isServe = config.command === 'serve';
      sheet.setMinify(!isServe);
    },

    configureServer(srv) {
      server = srv;
    },

    buildStart() {
      sheet.clear();
      emittedKeys.clear();
      cssChunks.clear();
      perFileStats.clear();
      compiler.clear();
      imports.clear();
      constCache.clear();
      constImporters.clear();
      chunkSeq = 0;
      sampleSnippet = '';
    },

    handleHotUpdate(ctx) {
      const cleanFile = ctx.file.split('?')[0];
      compiler.invalidate(cleanFile);
      constCache.delete(cleanFile);
      const importers = constImporters.get(cleanFile);
      if (importers && importers.size > 0) {
        const extra = [];
        for (const imp of importers) {
          compiler.invalidate(imp);
          const mod = ctx.server.moduleGraph.getModuleById(imp);
          if (mod) {
            ctx.server.moduleGraph.invalidateModule(mod);
            extra.push(mod);
          }
        }
        if (extra.length > 0) {
          return [...ctx.modules, ...extra];
        }
      }
      return undefined;
    },

    resolveId(id) {
      if (id === VIRTUAL_CSS_ID) return BASE_CSS_MODULE_ID;
      if (id.startsWith(RESOLVED_CSS_PREFIX)) return id;
      if (id === VIRTUAL_STATS_ID) return RESOLVED_STATS_ID;
      return null;
    },

    load(id) {
      if (id === BASE_CSS_MODULE_ID) {
        return BASE_ATOMIC_CSS;
      }
      if (id.startsWith(RESOLVED_CSS_PREFIX)) {
        return cssChunks.get(id) ?? '';
      }
      if (id === RESOLVED_STATS_ID) {
        return `export const kansoStats = ${JSON.stringify(getTotals(), null, 2)};`;
      }
      return null;
    },

    transform(code, id) {
      const cleanId = id.split('?')[0];
      if (!cleanId.endsWith('.ts') || cleanId.includes('node_modules')) return null;
      if (isServe) {
        forgetImports(cleanId);
        perFileStats.delete(cleanId);
      }
      if (!code.includes('@kanso/core')) {
        compiler.invalidate(cleanId);
        return null;
      }

      // In serve mode, compile each file into its own deterministic sheet so HMR re-transforms
      // never orphan shared atomic CSS rules (`_row`, `_box`, etc.) owned by that module!
      const result = isServe
        ? compiler.compile(code, cleanId, { devSourceLoc: true, resolveImportedConsts })
        : compileKanso(code, cleanId, sheet, { resolveImportedConsts });
      if (isServe && result.transformed) {
        for (const [cls, body] of result.rules) {
          sheet.addRaw(cls, body);
        }
      }

      const hasManualHot = code.includes('import.meta.hot');
      const isMountEntry = isServe && !hasManualHot && /\bmount\s*\(/.test(code);
      const modelBindings = isServe && !hasManualHot ? result.topLevelModels : [];
      const needsHmr = isMountEntry || modelBindings.length > 0;

      for (const w of result.warnings) {
        this.warn(w.message, { line: w.line, column: w.column });
      }

      if (!result.transformed && !needsHmr) return null;

      if (!result.transformed && needsHmr) {
        return {
          code: `${code}${buildModelHmrRelay(modelBindings, isMountEntry)}`,
          map: null,
        };
      }

      perFileStats.set(cleanId, result.stats);
      if (!sampleSnippet && cleanId.includes('app.ts')) {
        const lines = result.code.split('\n');
        const idx = lines.findIndex((l) => l.startsWith('const _t0 ='));
        if (idx >= 0) {
          sampleSnippet = lines.slice(idx, idx + 2).join('\n');
        }
      }

      let trailer = `\nimport ${JSON.stringify(BASE_CSS_MODULE_ID)};\n`;
      if (isServe) {
        const modCssId = `${RESOLVED_CSS_PREFIX}mod-${encodeURIComponent(cleanId)}.css`;
        const prevCss = cssChunks.get(modCssId);
        const nextCss = result.css;
        cssChunks.set(modCssId, nextCss);
        if (server && prevCss !== undefined && prevCss !== nextCss) {
          const cssMod = server.moduleGraph.getModuleById(modCssId);
          if (cssMod) server.moduleGraph.invalidateModule(cssMod);
        }
        if (nextCss) {
          trailer += `import ${JSON.stringify(modCssId)};\n`;
        }
      } else {
        let deltaCss = '';
        for (const [cls, body] of result.rules) {
          if (!emittedKeys.has(cls)) {
            emittedKeys.add(cls);
            deltaCss += formatAtomicRule(cls, body);
          }
        }
        if (deltaCss) {
          const chunkId = `${RESOLVED_CSS_PREFIX}chunk-${chunkSeq++}.css`;
          cssChunks.set(chunkId, deltaCss);
          trailer += `import ${JSON.stringify(chunkId)};\n`;
        }
      }

      if (needsHmr) {
        trailer += buildModelHmrRelay(modelBindings, isMountEntry);
      }

      return {
        code: `${result.code}${trailer}`,
        map: result.map,
      };
    },
  };
}
