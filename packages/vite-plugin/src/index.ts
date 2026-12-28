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

      // State-preserving HMR for mount() entrypoints in dev mode:
      // View updates re-execute mount() (which cleans old DOM via host._kd) while detached models keep live state!
      const isMountEntry = isServe && /\bmount\s*\(/.test(code) && !code.includes('import.meta.hot');

      const result = compileKanso(code, cleanId, sheet);

      for (const w of result.warnings) {
        this.warn(w.message, { line: w.line, column: w.column });
      }

      if (!result.transformed && !isMountEntry) return null;

      if (!result.transformed && isMountEntry) {
        return {
          code: `${code}\nif (import.meta.hot) { import.meta.hot.accept(); }\n`,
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
      if (isMountEntry) {
        trailer += `\nif (import.meta.hot) { import.meta.hot.accept(); }\n`;
      }

      return {
        code: `${result.code}${trailer}`,
        map: result.map,
      };
    },
  };
}
