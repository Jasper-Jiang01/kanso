import { describe, expect, it } from 'vitest';
import {
  Button,
  Column,
  Form,
  Input,
  Match,
  Text,
  createToken,
  inject,
  model,
  view,
} from '@kanso/core';
import { mountTest, testModel } from '../src/index';

describe('@kanso/testing Headless State-Graph & View Projection Harness', () => {
  it('tests detached models headlessly without DOM, tracking derived history & async resources', async () => {
    const Blueprint = model({ count: 1 })
      .derived((s) => ({
        squared: () => s.count * s.count,
      }))
      .resource(
        'remote',
        (s) => s.count,
        (n) =>
          new Promise<string>((resolve) =>
            setTimeout(() => resolve(`Item#${n}`), 15)
          )
      )
      .actions((s) => ({
        bump: () => {
          s.count += 2;
        },
      }));

    const h = testModel(Blueprint, { count: 2 });
    const tracked = h.track((m) => m.squared);
    expect(tracked.values).toEqual([4]);

    h.model.bump();
    h.flush();
    expect(tracked.values).toEqual([4, 16]);

    const res = await h.waitForResource((m) => m.remote);
    expect(res.status).toBe('ready');
    expect(res.data).toBe('Item#4');

    // Original singleton blueprint was never mutated
    expect(Blueprint.count).toBe(1);
    h.dispose();
    Blueprint.dispose();
  });

  it('mounts spatial views with lexical token injection, IME input simulation, and zero act() calls', () => {
    const DraftBlueprint = model({ name: '', submitted: '' }).actions((s) => ({
      setName: (v: string) => {
        s.name = v;
      },
      commit: (fd: FormData) => {
        s.submitted = String(fd.get('username') ?? '');
      },
    }));

    const DraftScope = createToken<typeof DraftBlueprint>();

    const ProfileForm = view(() => {
      const m = inject(DraftScope);
      return Form()
        .onSubmit(m.commit)
        .children(
          Input().name('username').value(() => m.name).onInput(m.setName),
          Button('保存提交').type('submit'),
          Match(() => Boolean(m.submitted), {
            then: () => Text(() => `已保存：${m.submitted}`),
          })
        );
    });

    const scoped = DraftBlueprint.create();
    const ui = mountTest(ProfileForm, {
      provide: [[DraftScope, scoped]],
    });

    ui.type('input[name="username"]', '简素架构', { ime: true });
    expect(scoped.name).toBe('简素架构');

    ui.submit();
    expect(ui.text()).toContain('已保存：简素架构');

    ui.cleanup();
    scoped.dispose();
    DraftBlueprint.dispose();
  });
});
