import type { ElementIR, TemplatePlan } from './ir.js';

function escapeHtml(str: string): string {
  return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function attributes(attrs: Map<string, string>, classes?: Set<string>): string {
  let result = classes?.size ? ` class="${escapeHtml([...classes].join(' ')).replace(/"/g, '&quot;')}"` : '';
  for (const [key, value] of attrs) {
    result += value === '' ? ` ${key}` : ` ${key}="${escapeHtml(value).replace(/"/g, '&quot;')}"`;
  }
  return result;
}

// Serialize static content and resolve logical targets together. Browser HTML
// parsing merges adjacent literals and creates no node for an empty string.
export function planTemplate(root: ElementIR): TemplatePlan {
  const plan: TemplatePlan = { html: '', nodes: 0, bindings: [] };
  function visit(el: ElementIR, path: number[]) {
    plan.nodes++;
    plan.html += `<${el.tag}${attributes(el.attrs, el.classes)}>`;
    let cursor = 0;
    let inText = false;
    let picturePart: number[] | undefined;
    for (const op of el.body) {
      switch (op.kind) {
        case 'literal':
          if (op.value) {
            if (!inText) cursor++;
            inText = true;
            plan.html += escapeHtml(op.value);
          }
          break;
        case 'svgMarkup':
          plan.html += op.value;
          break;
        case 'element':
          visit(op, [...path, cursor++]);
          inText = false;
          break;
        case 'picturePart':
          picturePart = [...path, cursor++];
          plan.html += `<${op.tag}${attributes(op.attrs)}>`;
          inText = false;
          break;
        case 'text':
          plan.html += ' ';
          plan.bindings.push({ path: [...path, cursor++], binding: op });
          break;
        case 'mount':
          // The closing delimiter is the anchor, independent of SSR content.
          plan.html += '<!--k--><!--/k-->';
          plan.bindings.push({ path: [...path, cursor + 1], binding: op });
          cursor += 2;
          inText = false;
          break;
        default: {
          const target = op.kind === 'attr' && op.target ? picturePart : path;
          if (!target) throw new Error('Missing picture part for attribute binding');
          plan.bindings.push({ path: target, binding: op });
        }
      }
    }
    if (!el.void) plan.html += `</${el.tag}>`;
  }
  visit(root, []);
  return plan;
}
