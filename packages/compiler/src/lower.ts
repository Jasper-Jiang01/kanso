import { prepareConstants, type ModuleEvaluator } from './modules.js';
import type { AstNode } from './bindings.js';
import { parseSync } from 'oxc-parser';
import type { AtomicCssSheet } from './css.js';
import {
  compileKansoCore,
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

export function prepareModuleConstants(code: string, id = 'module.ts'): ModuleEvaluator {
  const parsed = parseSync(id, code);
  return parsed.errors.length ? Object.assign(() => ({}), { view: () => undefined })
    : prepareConstants(parsed.program as AstNode, id, code);
}

export function extractModuleConstants(
  code: string,
  id = 'module.ts',
  resolve?: CompileOptions['resolveImportedConsts']
): Record<string, StaticConstValue> {
  return { ...prepareModuleConstants(code, id)(resolve) };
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
