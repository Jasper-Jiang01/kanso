export interface AstNode {
  type: string;
  start: number;
  end: number;
  [key: string]: any;
}

export function isFnExpr(node: AstNode | null | undefined): boolean {
  return Boolean(
    node && (node.type === 'ArrowFunctionExpression' || node.type === 'FunctionExpression')
  );
}

export function unwrapTsExpr(node: AstNode | null | undefined): AstNode | null | undefined {
  let cur = node;
  while (
    cur &&
    (cur.type === 'TSAsExpression' ||
      cur.type === 'TSSatisfiesExpression' ||
      cur.type === 'TSNonNullExpression' ||
      cur.type === 'TSTypeAssertion' ||
      cur.type === 'ParenthesizedExpression')
  ) {
    cur = cur.expression;
  }
  return cur;
}

function collectPatternBindings(pat: AstNode | null | undefined, out: Set<string>): void {
  if (!pat || typeof pat !== 'object') return;
  if (pat.type === 'Identifier' && pat.name) {
    out.add(pat.name);
    return;
  }
  if (pat.type === 'AssignmentPattern') {
    collectPatternBindings(pat.left, out);
  } else if (pat.type === 'RestElement') {
    collectPatternBindings(pat.argument, out);
  } else if (pat.type === 'ArrayPattern') {
    for (const el of pat.elements ?? []) collectPatternBindings(el, out);
  } else if (pat.type === 'ObjectPattern') {
    for (const p of pat.properties ?? []) {
      collectPatternBindings(p.type === 'RestElement' ? p.argument : p.value, out);
    }
  }
}

// Resolve references after collecting declarations so that lexical shadowing
// also applies before a declaration, without disabling lowering in other scopes.
export function analyzeBindings(program: AstNode) {
  interface Scope { parent?: Scope; names: Set<string>; refs: AstNode[] }
  const nested: Scope[] = [];
  const root: Scope = { names: new Set(), refs: [] };
  function enter(parent: Scope): Scope {
    const scope = { parent, names: new Set<string>(), refs: [] };
    nested.push(scope);
    return scope;
  }
  const writes: AstNode[] = [];
  // Function exports are live bindings. A destructuring assignment or a
  // loop target can replace them just like a direct assignment.
  function recordWrite(raw: AstNode | undefined): void {
    let target = unwrapTsExpr(raw);
    while (target?.type === 'MemberExpression') target = unwrapTsExpr(target.object);
    if (!target) return;
    switch (target.type) {
      case 'Identifier': writes.push(target); break;
      case 'ObjectPattern':
        for (const p of target.properties) recordWrite(p.type === 'RestElement' ? p.argument : p.value);
        break;
      case 'ArrayPattern':
        for (const p of target.elements) recordWrite(p);
        break;
      case 'RestElement': recordWrite(target.argument); break;
      case 'AssignmentPattern': recordWrite(target.left); break;
    }
  }
  const used = new Set<string>();
  const walk = (node: AstNode | AstNode[], scope: Scope, functionScope: Scope) => {
    if (Array.isArray(node)) {
      for (const child of node) if (child) walk(child, scope, functionScope);
      return;
    }
    if (node.type === 'Identifier') {
      used.add(node.name);
      // Module references have no inner scope that could shadow them.
      if (scope.parent) scope.refs.push(node);
      if (!node.typeAnnotation && !node.decorators?.length) return;
    }
    if (node.type === 'Literal' || node.type === 'TemplateElement') return;
    if (node.type === 'AssignmentExpression' || node.type === 'UpdateExpression' ||
        (node.type === 'UnaryExpression' && node.operator === 'delete')) {
      recordWrite(node.left ?? node.argument);
    } else if (node.type === 'ForOfStatement' || node.type === 'ForInStatement') {
      recordWrite(node.left);
    }
    if (node.type === 'VariableDeclaration') {
      const owner = node.kind === 'var' ? functionScope : scope;
      for (const decl of node.declarations) collectPatternBindings(decl.id, owner.names);
    }
    if (node.type === 'FunctionDeclaration' || node.type === 'ClassDeclaration') {
      collectPatternBindings(node.id, scope.names);
    }
    if (isFnExpr(node) || node.type === 'FunctionDeclaration') {
      scope = functionScope = enter(scope);
      if (node.type === 'FunctionExpression') collectPatternBindings(node.id, scope.names);
      for (const param of node.params) collectPatternBindings(param, scope.names);
    } else if (['BlockStatement', 'CatchClause', 'ForStatement', 'ForInStatement',
                'ForOfStatement', 'SwitchStatement', 'ClassExpression', 'StaticBlock'].includes(node.type)) {
      scope = enter(scope);
      if (node.type === 'CatchClause') collectPatternBindings(node.param, scope.names);
      if (node.type === 'ClassExpression') collectPatternBindings(node.id, scope.names);
      if (node.type === 'StaticBlock') functionScope = scope;
    }
    for (const key in node) {
      const child = node[key];
      if (child && typeof child === 'object' && Object.hasOwn(node, key)) walk(child, scope, functionScope);
    }
  };
  walk(program, root, root);

  const shadowed = new WeakSet<AstNode>();
  for (const scope of nested) {
    for (const id of scope.refs) {
      for (let cur = scope; cur.parent; cur = cur.parent) {
        if (cur.names.has(id.name)) {
          shadowed.add(id);
          break;
        }
      }
    }
  }
  const mutated = new Set(writes.filter(id => !shadowed.has(id)).map(id => id.name));
  // Writes through a module-scope alias also invalidate the original object.
  // Walk backwards so chains of aliases are handled in declaration order.
  if (mutated.size) {
    for (let i = program.body.length - 1; i >= 0; i--) {
      const stmt = program.body[i];
      const decl = stmt.type === 'ExportNamedDeclaration' ? stmt.declaration : stmt;
      if (decl?.type !== 'VariableDeclaration') continue;
      for (let j = decl.declarations.length - 1; j >= 0; j--) {
        const d = decl.declarations[j];
        if (!mutated.has(d.id?.name)) continue;
        let base = unwrapTsExpr(d.init);
        while (base?.type === 'MemberExpression') base = unwrapTsExpr(base.object);
        if (base?.type === 'Identifier') mutated.add(base.name);
      }
    }
  }
  // Every generated base has a distinct spelling before the optional $ suffix.
  const name = (base: string) => {
    while (used.has(base)) base += '$';
    return base;
  };
  return { mutated, shadowed, name };
}
