import { isFnExpr, unwrapTsExpr, type AstNode } from './bindings.js';
import { AtomicCssSheet } from './css.js';
import { lowerElement, unwrapChain } from './element.js';
import type { Constants } from './constants.js';
import type { ElementIR } from './ir.js';
import type { StaticView } from './static-view.js';

const containers = new Set(['Row', 'Box', 'Stack', 'Grid', 'Column']);
const leaves = new Set(['Text', 'Label', 'Badge', 'Button', 'Spacer', 'Divider']);

export function summarizeView(
  fn: AstNode, source: string, id: string, primAliases: Map<string, string>,
  shadowed: WeakSet<AstNode>, constants: Constants
): StaticView | undefined {
  if (!(isFnExpr(fn) || fn.type === 'FunctionDeclaration') || fn.async || fn.generator ||
      fn.params.length || !fn.body) return;
  const statements = fn.body.type === 'BlockStatement' ? fn.body.body : null;
  if (statements && (statements.length !== 1 || statements[0].type !== 'ReturnStatement')) return;
  const body = unwrapTsExpr(statements ? statements[0].argument : fn.body);
  if (!body || body.end - body.start > 8192) return;

  // Validate every argument, including ones a known builder may ignore.
  // A static-looking result alone does not prove the call had no side effects.
  let remaining = 64;
  function safe(node: AstNode): boolean {
    if (constants.getStaticLiteral(node).ok) return true;
    if (node.type === 'ObjectExpression') return !!constants.parseStaticObject(node);
    const chain = unwrapChain(node, primAliases, shadowed);
    if (!chain || --remaining < 0 || node.optional) return false;
    const { primitiveName, steps, rootArgs } = chain;
    if (!containers.has(primitiveName) && !leaves.has(primitiveName)) return false;
    if (leaves.has(primitiveName) && (rootArgs.length > 1 ||
        rootArgs.some(n => !constants.getStaticLiteral(n).ok))) return false;
    return rootArgs.every(safe) && steps.every(step =>
      step.name !== 'as' && step.args.every(arg => step.name === 'children'
        ? containers.has(primitiveName) && safe(arg)
        : constants.getStaticLiteral(arg).ok || (arg.type === 'ObjectExpression' && !!constants.parseStaticObject(arg))));
  }
  if (!safe(body)) return;

  // A rejected candidate never mutates the application's sheet or imports.
  const sheet = new AtomicCssSheet();
  const tree = lowerElement(body, {
    source, fileLabel: id, devSourceLoc: false, sheet, constants, primAliases, shadowed,
    inlineableViews: new Map(), inliningStack: new Set(), warnings: [], seenWarnings: new Set(),
    reactiveParams: new Set(), nested: () => ({ source: '', edits: [] }),
  }, true);
  if (!tree) return;
  function freeze(el: ElementIR): StaticView['root'] | undefined {
    const children: StaticView['root']['children'] = [];
    for (const op of el.body) {
      if (op.kind === 'literal') children.push(op.value);
      else if (op.kind === 'element') {
        const child = freeze(op);
        if (!child) return;
        children.push(child);
      } else return;
    }
    return { tag: el.tag, classes: [...el.classes], attrs: [...el.attrs], children };
  }
  const root = freeze(tree);
  if (!root) return;
  const rules = [...sheet.entries()];
  // Selector rules embed class names and cannot be remapped as declarations.
  if (rules.some(([, css]) => css.includes('{'))) return;
  const file = id.split('/').slice(-2).join('/');
  const location = file + ':' + source.slice(0, body.start).split('\n').length;
  const view = { root, rules, location };
  // Folded tokens may be much larger than the actual return expression.
  return JSON.stringify(view).length <= 16384 ? view : undefined;
}
