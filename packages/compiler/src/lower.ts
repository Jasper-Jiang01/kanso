import { parseSync } from 'oxc-parser';
import type { AtomicCssSheet } from './css.js';
import {
  compileKansoCore,
  extractModuleConstantsCore,
  type CompileOptions,
  type CompileResult,
  type CompileStats,
  type CompileWarning,
  type StaticConstValue,
} from './core.js';

export type {
  CompileOptions,
  CompileResult,
  CompileStats,
  CompileWarning,
  StaticConstValue,
};

export function extractModuleConstants(
  code: string,
  id = 'module.ts'
): Record<string, StaticConstValue> {
  return extractModuleConstantsCore(code, id, (fileId, src) => parseSync(fileId, src));
}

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
