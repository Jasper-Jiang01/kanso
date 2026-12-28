import type { Plugin } from 'vite';
import {
  AtomicCssSheet,
  BASE_ATOMIC_CSS,
  compileKanso,
  formatAtomicRule,
  type CompileStats,
} from '@kanso/compiler';

const VIRTUAL_CSS_ID = 'virtual:kanso.css';
const RESOLVED_CSS_PREFIX = '\0virtual:kanso-css:';
const VIRTUAL_STATS_ID = 'virtual:kanso-stats';
const RESOLVED_STATS_ID = '\0virtual:kanso-stats';

function findStatefulModelBindings(code: string): string[] {
  const names = new Set<string>();
  // Match top-level `const Foo = model(` or `export const Foo = model(`
  const modelRe = /(?:^|\n)\s*(?:export\s+)?const\s+([A-Za-z_$][\w$]*)\s*=\s*model\s*\(/g;
  let m: RegExpExecArray | null;
  while ((m = modelRe.exec(code)) !== null) {
    names.add(m[1]);
  }
  // Match top-level local scoped instances `const draft = SomeBlueprint.create(`
  const createRe = /(?:^|\n)\s*(?:export\s+)?const\s+([A-Za-z_$][\w$]*)\s*=\s*[A-Za-z_$][\w$]*\.create\s*\(/g;
  while ((m = createRe.exec(code)) !== null) {
    names.add(m[1]);
  }
  return Array.from(names);
}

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
  let chunkSeq = 0;
  let baseEmitted = false;
  let sampleSnippet = '';
  let isServe = false;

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
    },

    buildStart() {
      emittedKeys.clear();
      cssChunks.clear();
      perFileStats.clear();
      chunkSeq = 0;
      baseEmitted = false;
      sampleSnippet = '';
    },

    resolveId(id) {
      if (id === VIRTUAL_CSS_ID) return `${RESOLVED_CSS_PREFIX}base.css`;
      if (id.startsWith(RESOLVED_CSS_PREFIX)) return id;
      if (id === VIRTUAL_STATS_ID) return RESOLVED_STATS_ID;
      return null;
    },

    load(id) {
      if (id === `${RESOLVED_CSS_PREFIX}base.css`) {
        if (!baseEmitted) {
          baseEmitted = true;
          return BASE_ATOMIC_CSS;
        }
        return '';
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
      if (!code.includes('@kanso/core')) return null;

      const hasManualHot = code.includes('import.meta.hot');
      const isMountEntry = isServe && !hasManualHot && /\bmount\s*\(/.test(code);
      const modelBindings = isServe && !hasManualHot ? findStatefulModelBindings(code) : [];
      const needsHmr = isMountEntry || modelBindings.length > 0;

      const result = compileKanso(code, cleanId, sheet);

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

      let deltaCss = '';
      if (!baseEmitted) {
        baseEmitted = true;
        deltaCss += BASE_ATOMIC_CSS;
      }
      for (const [cls, body] of result.rules) {
        if (!emittedKeys.has(cls)) {
          emittedKeys.add(cls);
          deltaCss += formatAtomicRule(cls, body);
        }
      }

      let trailer = '';
      if (deltaCss) {
        const chunkId = `${RESOLVED_CSS_PREFIX}chunk-${chunkSeq++}.css`;
        cssChunks.set(chunkId, deltaCss);
        trailer += `\nimport ${JSON.stringify(chunkId)};\n`;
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
