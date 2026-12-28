import type { Plugin } from 'vite';
import {
  AtomicCssSheet,
  BASE_ATOMIC_CSS,
  compileKanso,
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
      if (!id.endsWith('.ts') || id.includes('node_modules')) return null;
      if (!code.includes('@kanso/core')) return null;

      const result = compileKanso(code, id, sheet);
      if (!result.transformed) return null;

      perFileStats.set(id, result.stats);
      if (!sampleSnippet && id.includes('app.ts')) {
        const lines = result.code.split('\n');
        const idx = lines.findIndex((l) => l.startsWith('const _t0 ='));
        if (idx >= 0) {
          sampleSnippet = lines.slice(idx, idx + 2).join('\n');
        }
      }

      // Emit only newly discovered atomic rules for this module (zero duplicates across bundle)
      let deltaCss = '';
      if (!baseEmitted) {
        baseEmitted = true;
        deltaCss += BASE_ATOMIC_CSS;
      }
      for (const [cls, body] of result.rules) {
        if (!emittedKeys.has(cls)) {
          emittedKeys.add(cls);
          deltaCss += `.${cls}{${body}}\n`;
        }
      }

      let cssImport = '';
      if (deltaCss) {
        const chunkId = `${RESOLVED_CSS_PREFIX}chunk-${chunkSeq++}.css`;
        cssChunks.set(chunkId, deltaCss);
        cssImport = `\nimport ${JSON.stringify(chunkId)};\n`;
      }

      return {
        code: `${result.code}${cssImport}`,
        map: null,
      };
    },
  };
}
