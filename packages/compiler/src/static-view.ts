import type { AtomicCssSheet } from './css.js';
import type { ElementIR } from './ir.js';

// Serializable and deliberately expression-free. Class names are logical
// tokens until the consuming stylesheet allocates its own production names.
interface StaticNode {
  tag: string;
  attrs: [string, string][];
  classes: string[];
  children: (string | StaticNode)[];
}

export interface StaticView {
  root: StaticNode;
  rules: [string, string][];
  location: string;
}

export function materialize(view: StaticView, sheet: AtomicCssSheet, dev: boolean): ElementIR {
  const names = new Map(view.rules.map(([key, css]) => [key, sheet.addRaw(key, css)]));
  function build(node: StaticNode): ElementIR {
    return {
      kind: 'element', tag: node.tag, void: node.tag === 'hr',
      attrs: new Map(node.attrs), classes: new Set(node.classes.map(c => names.get(c) ?? c)),
      body: node.children.map(child => typeof child === 'string'
        ? { kind: 'literal', value: child } : build(child)),
    };
  }
  const root = build(view.root);
  if (dev) root.attrs.set('data-k-loc', view.location);
  return root;
}
