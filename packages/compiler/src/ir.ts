// Parser-independent, data-only IR. Source slices are expressions, never
// statements. Keep evaluation policy explicit until the final JS emitter.
// Nested rewrites are relative to their own source slice, so an abandoned
// builder chain can discard its plan before allocating any template IDs.
export interface Edit {
  start: number;
  end: number;
  replacement: ElementIR | ControlFlow | { kind: 'keyframes'; name: string };
}

export interface Fragment {
  source: string;
  edits: Edit[];
}

export interface Expression {
  source: string;
  accessor: boolean;
}

export type Key =
  | { kind: 'implicit' }
  | { kind: 'property'; value: string | number | boolean }
  | { kind: 'function'; expression: Fragment };

export type Branch = Fragment & { accessor: boolean };

export type ControlFlow =
  | { kind: 'when'; condition: Expression; then: Branch; otherwise?: Branch }
  | { kind: 'for'; items: Expression; key: Key; render: Fragment }
  | { kind: 'reader'; value: Expression; shorthand?: string };

export type Binding =
  | { kind: 'text' | 'svg' | 'variant' | 'draggable'; value: Expression }
  | { kind: 'mount'; child: Fragment }
  | { kind: 'attr'; name: string; value: Expression; target?: 'picturePart' }
  | { kind: 'style'; name: string; value: Expression; format?: 'tone' | 'string' | 'size' | 'cssPx' | 'cssString' }
  | { kind: 'event'; name: string; handler: string | Fragment; adapter?: 'change' | 'submit' | 'prevent' }
  | { kind: 'allowDrop' }
  | { kind: 'input' | 'ref'; handler: string }
  | { kind: 'focus'; condition?: Expression }
  | { kind: 'directive'; directive: string; options?: Expression };

// Preserve evaluation order, including the value binding before an option's
// label. Only the template planner knows about DOM indices or slot widths.
export type Operation =
  | ElementIR
  | { kind: 'literal' | 'svgMarkup'; value: string }
  | { kind: 'picturePart'; tag: 'img' | 'source'; attrs: Map<string, string> }
  | Binding;

export interface ElementIR {
  kind: 'element';
  tag: string;
  void: boolean;
  classes: Set<string>;
  attrs: Map<string, string>;
  body: Operation[];
}

export interface TemplatePlan {
  html: string;
  nodes: number;
  bindings: { path: number[]; binding: Binding }[];
}
