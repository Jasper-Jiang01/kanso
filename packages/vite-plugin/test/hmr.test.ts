import { describe, expect, it } from 'vitest';
import { kansoPlugin } from '../src/index';

describe('@kanso/vite-plugin HMR State Relay & AOT Integration', () => {
  it('injects state-preserving HMR relay for detached models and local .create() scopes in serve mode', () => {
    const plugin = kansoPlugin();
    (plugin.configResolved as Function)({ command: 'serve' });

    const modelSrc = `
import { model } from '@kanso/core';
export const CounterModel = model({ count: 0 }).actions((s) => ({ inc: () => s.count++ }));
`;
    const modelOut = (plugin.transform as Function).call(
      { warn: () => {} },
      modelSrc,
      '/app/src/models/counter.ts'
    );
    expect(modelOut).toBeTruthy();
    expect(modelOut.code).toContain('import.meta.hot.dispose');
    expect(modelOut.code).toContain('CounterModel');
    expect(modelOut.code).toContain('__kansoModels');

    const viewSrc = `
import { Column, Text, mount } from '@kanso/core';
const localDraft = DraftBlueprint.create({ text: 'hi' });
mount(() => Column().children(Text('Hello')), document.body);
`;
    const viewOut = (plugin.transform as Function).call(
      { warn: () => {} },
      viewSrc,
      '/app/src/main.ts'
    );
    expect(viewOut).toBeTruthy();
    expect(viewOut.code).toContain('_tpl(');
    expect(viewOut.code).toContain('localDraft');
    expect(viewOut.code).toContain('import.meta.hot.accept()');
  });

  it('emits zero HMR boilerplate in production build mode', () => {
    const plugin = kansoPlugin();
    (plugin.configResolved as Function)({ command: 'build' });

    const viewSrc = `
import { Column, Text, mount } from '@kanso/core';
mount(() => Column().children(Text('Prod')), document.body);
`;
    const out = (plugin.transform as Function).call(
      { warn: () => {} },
      viewSrc,
      '/app/src/main.ts'
    );
    expect(out.code).toContain('_tpl(');
    expect(out.code).not.toContain('import.meta.hot');
  });

  it('never leaks function-scoped component-local .create() variables into module top-level HMR map', () => {
    const plugin = kansoPlugin();
    (plugin.configResolved as Function)({ command: 'serve' });

    const componentSrc = `
import { Column, Text } from '@kanso/core';
import { ColumnQuickDraft } from './workspace';

export function KanbanColumn() {
  const localDraft = ColumnQuickDraft.create();
  return Column(Text(localDraft.title));
}
`;
    const out = (plugin.transform as Function).call(
      { warn: () => {} },
      componentSrc,
      '/app/src/views/board.ts'
    );
    expect(out.code).toContain('_tpl(');
    // `localDraft` is function-scoped and MUST NOT be referenced at module top-level in `__km`!
    expect(out.code).not.toContain('__km');
  });

  it('retains full per-module atomic CSS across repeated serve-mode HMR re-transforms without orphaning shared rules', () => {
    const plugin = kansoPlugin();
    (plugin.configResolved as Function)({ command: 'serve' });

    const fileA1 = `
import { Row, Text } from '@kanso/core';
export const Header = () => Row({ gap: 16 }, Text('Logo'));
`;
    const fileB = `
import { Row, Text } from '@kanso/core';
export const Footer = () => Row({ gap: 16 }, Text('Copyright'));
`;
    const fileA2 = `
import { Row, Text } from '@kanso/core';
export const Header = () => Row({ gap: 24 }, Text('Logo Updated'));
`;

    const outA1 = (plugin.transform as Function).call({ warn: () => {} }, fileA1, '/app/src/header.ts');
    const outB = (plugin.transform as Function).call({ warn: () => {} }, fileB, '/app/src/footer.ts');
    // Re-transforming header.ts after an edit MUST keep `_row` and `_text` intact in its virtual CSS module!
    const outA2 = (plugin.transform as Function).call({ warn: () => {} }, fileA2, '/app/src/header.ts');

    const extractImports = (js: string): string[] =>
      Array.from(js.matchAll(/import\s+"([^"]*kanso-css:[^"]+)";/g), (m) =>
        JSON.parse(`"${m[1]}"`)
      );

    const activeCssIds = new Set([...extractImports(outA2.code), ...extractImports(outB.code)]);
    const combinedCss = Array.from(activeCssIds)
      .map((id) => (plugin.load as Function)(id) ?? '')
      .join('\n');

    expect(combinedCss).toContain(':where(._row){display:flex;flex-direction:row}');
    expect(combinedCss).toContain('._g_24px{gap:24px}');
    expect(combinedCss).toContain('._g_16px{gap:16px}');
    expect(combinedCss).toContain('box-sizing:border-box');
  });
});
