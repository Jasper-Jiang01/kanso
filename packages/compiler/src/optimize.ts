import type { ElementIR } from './ir.js';

// Lowering creates a private tree per compilation. Compact in place before
// computing paths. Never cross a binding, slot, child element or raw SVG.
export function mergeLiterals(element: ElementIR): void {
  const body = element.body;
  let write = 0;
  for (let i = 0; i < body.length; i++) {
    const op = body[i];
    if (op.kind === 'element') mergeLiterals(op);
    if (op.kind === 'literal') {
      if (!op.value) continue;
      const prior = body[write - 1];
      if (prior?.kind === 'literal') {
        prior.value += op.value;
        continue;
      }
    }
    body[write++] = op;
  }
  body.length = write;
}

// Only immutable HTML is shared. Each call still clones a fresh node and
// executes its own bindings. The pool's lifetime is exactly one module.
export class TemplatePool {
  readonly html: string[] = [];
  private readonly indices = new Map<string, number>();
  constructor(readonly enabled: boolean) {}

  register(html: string): number {
    if (this.enabled) {
      const index = this.indices.get(html);
      if (index !== undefined) return index;
      this.indices.set(html, this.html.length);
    }
    return this.html.push(html) - 1;
  }
}

// Walk to a descendant from the nearest already-needed ancestor. Do not add
// speculative walks: the same set of pointers must exist before mounting.
// Only pointer declarations move; handlers and reactive reads keep their order.
export function planWalks(paths: Map<string, string>, root: string, enabled: boolean) {
  const walks = [];
  for (const [key, target] of paths) {
    let from = root;
    let suffix = key;
    if (enabled) {
      for (let i = key.lastIndexOf(','); i > 0; i = key.lastIndexOf(',', i - 1)) {
        const parent = paths.get(key.slice(0, i));
        if (parent) {
          from = parent;
          suffix = key.slice(i + 1);
          break;
        }
      }
    }
    walks.push({ key, from, suffix, target });
  }
  // Every proper prefix is shorter, including multi-digit child indices.
  if (enabled) walks.sort((a, b) => a.key.length - b.key.length);
  return walks;
}
