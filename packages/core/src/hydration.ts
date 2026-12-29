// Only the SSR hydrate() entry creates this adapter. Each invocation owns its
// cursors and maps, including nested island hydration.
export function createHydration(first: Node) {
  const root = first.parentNode;
  const children = new WeakMap<Node, Node[]>();
  const starts = new WeakMap<Node, Node>();
  const tokens = new WeakMap<Node, Node>();
  const adopted = new WeakMap<Node, Node>();

  // Server slots contain already rendered nodes. The compiler's paths count
  // only the two delimiters, even when there are several adjacent slots.
  function logicalChildren(parent: Node): Node[] {
    const cached = children.get(parent);
    if (cached) return cached;
    const nodes: Node[] = [];
    let start: Node | undefined;
    for (const child of parent.childNodes) {
      if (child.nodeType === 8 && child.nodeValue === 'k') start = child;
      if (child.nodeType === 8 && child.nodeValue === '/k' && start) {
        starts.set(child, start);
        start = undefined;
      }
      if (!start || start === child) nodes.push(child);
    }
    children.set(parent, nodes);
    return nodes;
  }

  // Don't adopt stale branches on a client/server mismatch. A single space
  // in an AOT template is the placeholder for a dynamic text binding.
  function matches(node: Node, template: Node): boolean {
    if (node.nodeName !== template.nodeName) return false;
    if (node.nodeType !== 1) return template.nodeValue === ' ' || node.nodeValue === template.nodeValue;
    const actual = logicalChildren(node);
    // Empty text serializes to nothing. _walk will create the missing text node.
    if (!actual.length && template.childNodes.length === 1 &&
        template.firstChild?.nodeType === 3 && template.firstChild.nodeValue === ' ') return true;
    return actual.length === template.childNodes.length &&
      actual.every((child, i) => matches(child, template.childNodes[i]));
  }

  const session = {
    cursor: first as Node | null,
    children(parent: Node) {
      if (parent.nodeType === 11) {
        return Array.from(parent.childNodes, n => adopted.get(n) ?? n);
      }
      return logicalChildren(parent);
    },
    take(template: Node) {
      const node = session.cursor;
      if (!node || !matches(node, template)) return;
      session.cursor = node.nextSibling;
      return node;
    },
    finish(container: Node, nodes: Node[]) {
      if (container !== root) return;
      const keep = new Set(nodes);
      for (const child of Array.from(container.childNodes)) {
        if (!keep.has(child)) container.removeChild(child);
      }
    },
    slot(anchor: Comment, render: () => void) {
      const previous = session.cursor;
      session.cursor = starts.get(anchor)?.nextSibling ?? null;
      try {
        render();
      } finally {
        session.cursor = previous;
      }
    },
    insert(parent: Node, nodes: Node[], anchor: Node) {
      const start = starts.get(anchor);
      if (start) {
        // Keep matched elements connected (including the focused input).
        // Discard stale rows and old control-flow anchors only inside this slot.
        const keep = new Set(nodes);
        let current = start.nextSibling;
        while (current && current !== anchor) {
          const next = current.nextSibling;
          if (!keep.has(current)) parent.removeChild(current);
          current = next;
        }
        let ref = anchor;
        for (let i = nodes.length - 1; i >= 0; i--) {
          const node = nodes[i];
          if (node.nextSibling !== ref) parent.insertBefore(node, ref);
          ref = node;
        }
        return;
      }
      if (parent.nodeType === 11) anchor = tokens.get(anchor) ?? anchor;
      for (const node of nodes) {
        if (parent.nodeType === 11 && node.parentNode?.nodeType === 1) {
          // Match/List assemble fragments before attaching to the final slot.
          // Moving live children through those fragments would blur inputs.
          const token = document.createComment('');
          adopted.set(token, node);
          tokens.set(node, token);
          parent.insertBefore(token, anchor);
        } else {
          parent.insertBefore(node, anchor);
        }
      }
    },
  };
  return session;
}
