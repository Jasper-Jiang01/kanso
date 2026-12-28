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
});
