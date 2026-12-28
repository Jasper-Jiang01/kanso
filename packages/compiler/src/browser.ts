import { incremental } from './incremental.js';
import * as acorn from 'acorn';
import { transform } from 'sucrase';
import {
  AtomicCssSheet,
  BASE_ATOMIC_CSS,
  BREAKPOINTS,
  formatAtomicRule,
  type ResponsiveSpec,
  type StateStyleSpec,
} from './css.js';
import {
  compileKansoCore,
  type CompileOptions,
  type CompileResult,
  type CompileStats,
  type CompileWarning,
} from './core.js';

export {
  AtomicCssSheet,
  BASE_ATOMIC_CSS,
  BREAKPOINTS,
  formatAtomicRule,
  type CompileOptions,
  type CompileResult,
  type CompileStats,
  type CompileWarning,
  type ResponsiveSpec,
  type StateStyleSpec,
};

export interface BrowserCompileResult extends CompileResult {
  parseError?: string;
}

/**
 * Browser-executable AOT Kanso compiler (powered by Sucrase TS stripping + Acorn ESTree).
 * Runs 100% client-side in < 5ms for interactive Playgrounds and online sandboxes.
 */
export function compileKansoBrowser(
  tsCode: string,
  id = 'playground.ts',
  sharedSheet?: AtomicCssSheet,
  options?: CompileOptions
): BrowserCompileResult {
  try {
    const stripped = transform(tsCode, {
      transforms: ['typescript'],
      disableESTransforms: true,
    }).code;

    const res = compileKansoCore(
      stripped,
      id,
      sharedSheet,
      (_fileId, src) => {
        const program = acorn.parse(src, {
          ecmaVersion: 'latest',
          sourceType: 'module',
        });
        return { program, errors: [] };
      },
      options
    );

    return res;
  } catch (err) {
    return {
      code: tsCode,
      map: null,
      css: '',
      rules: [],
      stats: {
        templatesExtracted: 0,
        staticNodesEvaporated: 0,
        dynamicSlotsBound: 0,
        atomicRulesGenerated: 0,
      },
      warnings: [],
      topLevelModels: [],
      transformed: false,
      parseError: err instanceof Error ? err.message : String(err),
    };
  }
}

export type { IncrementalOptions } from './incremental.js';
export const createIncrementalBrowserCompiler = (capacity?: number) => incremental(compileKansoBrowser, capacity);
