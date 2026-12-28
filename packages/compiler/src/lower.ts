import { parseSync } from 'oxc-parser';
import type { AtomicCssSheet } from './css.js';
import {
  compileKansoCore,
  type CompileOptions,
  type CompileResult,
  type CompileStats,
  type CompileWarning,
} from './core.js';

export type { CompileOptions, CompileResult, CompileStats, CompileWarning };

export function compileKanso(
  code: string,
  id = 'module.ts',
  sharedSheet?: AtomicCssSheet,
  options?: CompileOptions
): CompileResult {
  return compileKansoCore(
    code,
    id,
    sharedSheet,
    (fileId, src) => parseSync(fileId, src),
    options
  );
}
