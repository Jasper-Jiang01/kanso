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
  interface Scope { parent?: Scope; names: Set<string> }
  const root: Scope = { names: new Set() };
  const references = new Map<AstNode, Scope>();
  const writes: AstNode[] = [];
  const used = new Set<string>();
  const walk = (node: AstNode | AstNode[], scope: Scope, functionScope: Scope) => {
    if (Array.isArray(node)) {
      for (const child of node) if (child) walk(child, scope, functionScope);
      return;
    }
    if (node.type === 'Identifier') {
      used.add(node.name);
      references.set(node, scope);
    }
    if (node.type === 'AssignmentExpression' || node.type === 'UpdateExpression') {
      let target = unwrapTsExpr(node.left ?? node.argument);
      while (target?.type === 'MemberExpression') target = unwrapTsExpr(target.object);
      if (target?.type === 'Identifier') writes.push(target);
    }
    if (node.type === 'VariableDeclaration') {
      const owner = node.kind === 'var' ? functionScope : scope;
      for (const decl of node.declarations) collectPatternBindings(decl.id, owner.names);
    }
    if (node.type === 'FunctionDeclaration' || node.type === 'ClassDeclaration') {
      collectPatternBindings(node.id, scope.names);
    }
    if (isFnExpr(node) || node.type === 'FunctionDeclaration') {
      scope = functionScope = { parent: scope, names: new Set() };
      if (node.type === 'FunctionExpression') collectPatternBindings(node.id, scope.names);
      for (const param of node.params) collectPatternBindings(param, scope.names);
    } else if (['BlockStatement', 'CatchClause', 'ForStatement', 'ForInStatement',
                'ForOfStatement', 'SwitchStatement', 'ClassExpression', 'StaticBlock'].includes(node.type)) {
      scope = { parent: scope, names: new Set() };
      if (node.type === 'CatchClause') collectPatternBindings(node.param, scope.names);
      if (node.type === 'ClassExpression') collectPatternBindings(node.id, scope.names);
      if (node.type === 'StaticBlock') functionScope = scope;
    }
    for (const child of Object.values(node)) {
      if (child && typeof child === 'object') walk(child, scope, functionScope);
    }
  };
  walk(program, root, root);

  const shadowed = new WeakSet<AstNode>();
  for (const [id, scope] of references) {
    for (let cur = scope; cur.parent; cur = cur.parent) {
      if (cur.names.has(id.name)) {
        shadowed.add(id);
        break;
      }
    }
  }
  const mutated = new Set(writes.filter(id => !shadowed.has(id)).map(id => id.name));
  // Every generated base has a distinct spelling before the optional $ suffix.
  const name = (base: string) => {
    while (used.has(base)) base += '$';
    return base;
  };
  return { mutated, shadowed, name };
}
