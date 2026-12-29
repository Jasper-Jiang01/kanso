import { it, expect } from 'vitest';
import { transformSync } from 'esbuild';
import * as core from '@kanso/core';
import * as runtime from '@kanso/core/runtime';
import { compileKanso } from '../../compiler/src/index';
import { hydrate, renderToString } from '../src/index';

function fixture(children: string) {
  const { code } = compileKanso(`
    import { model, view, Column, Text, Input, Button, When, For } from '@kanso/core';
    export const state = model({
      ok:true, msg:'B', rows:[{id:1,label:'A'}], hits:0, click(){ this.hits++; }
    });
    export const app = view(state, s=>Column(${children}, Text(s.msg)));
  `);
  const mod = { exports: {} as {app: () => core.Renderable; state: any} };
  const js = transformSync(code, {loader:'ts',format:'cjs'}).code;
  new Function('module','exports','require',js)(mod, mod.exports, (name: string) =>
    name === '@kanso/core/runtime' ? runtime : core
  );
  const {app,state} = mod.exports;
  const host = document.body.appendChild(document.createElement('div'));
  host.innerHTML = renderToString(app);
  const start = () => {
    const dispose = hydrate(app,host);
    return () => {
      dispose();
      state.dispose();
      host.remove();
    };
  };
  return {host,state,start};
}

it.each(['When(s.ok,Text("A"))','For(s.rows, r=>Text(r.label))'])(
  'hydrates %s without shifting the following text binding', child => {
    const {host,state,start} = fixture(child);
    const before = Array.from(host.querySelectorAll('p'));
    const stop = start();
    try {
      expect(host.textContent).toBe('AB');
      before.forEach((el,i) => expect(host.querySelectorAll('p')[i]).toBe(el));
      state.msg = 'C';
      core.flushSync();
      expect(host.textContent).toBe('AC');
      state.ok = false;
      state.rows = [];
      core.flushSync();
      expect(host.textContent).toBe('C');
      state.ok = true;
      state.rows = [{id:2,label:'A'}];
      core.flushSync();
      expect(host.textContent).toBe('AC');
    } finally { stop(); }
    expect(host.childNodes.length).toBe(0);
  }
);

it('preserves focus and event identity across adjacent slots, empty branches and keyed moves', () => {
  const {host,state,start} = fixture(`
    When(s.ok,Input()), When(!s.ok,Text("off")),
    For([{id:1,label:"X"},{id:2,label:"Y"}], r=>Button(r.label).click(s.click)),
    For(s.rows, r=>Column(When(s.ok,Text(r.label)),Text(s.msg)))`);
  const input = host.querySelector('input')!;
  const button = host.querySelector('button')!;
  input.focus();
  const stop = start();
  try {
    expect(document.activeElement).toBe(input);
    expect(host.querySelector('button')).toBe(button);
    button.click();
    core.flushSync();
    expect(state.hits).toBe(1);
    expect(host.textContent).toBe('XYABB');
    state.rows = [{id:2,label:'Z'},...state.rows];
    core.flushSync();
    expect(host.textContent).toBe('XYZBABB');
    const originalRow = host.firstElementChild!.querySelectorAll('div')[1];
    state.rows = [...state.rows].reverse();
    core.flushSync();
    expect(host.textContent).toBe('XYABZBB');
    expect(host.firstElementChild!.querySelectorAll('div')[0]).toBe(originalRow);
    state.ok = false;
    state.msg = 'C';
    core.flushSync();
    expect(host.textContent).toBe('offXYCCC');
  } finally { stop(); }
});

it('hydrates an initially empty text binding without duplicating its parent', () => {
  const {host,state,start} = fixture('When(s.ok,Input()), Text(s.ok ? "" : "on")');
  const original = host.firstChild;
  const stop = start();
  try {
    expect(host.childNodes.length).toBe(1);
    expect(host.firstChild).toBe(original);
    state.ok = false;
    core.flushSync();
    expect(host.textContent).toBe('onB');
  } finally { stop(); }
});

it('reconciles stale slot content without replacing its static siblings', () => {
  const {host,state,start} = fixture('When(s.ok, Text("server"), Text("client")), For(s.rows, r=>Text(r.label))');
  const sibling = host.querySelector('p:last-child');
  state.ok = false;
  state.rows = [];
  const stop = start();
  try {
    expect(host.textContent).toBe('clientB');
    expect(host.querySelector('p:last-child')).toBe(sibling);
    state.rows = [{id:2,label:'Z'}];
    core.flushSync();
    expect(host.textContent).toBe('clientZB');
  } finally { stop(); }
});

it('replaces incompatible root markup once and binds the new tree', () => {
  const {host,state,start} = fixture('When(s.ok,Text("A"))');
  host.innerHTML = '<section>outdated</section>';
  const stop = start();
  try {
    expect(host.textContent).toBe('AB');
    expect(host.childNodes.length).toBe(1);
    state.msg = 'C';
    core.flushSync();
    expect(host.textContent).toBe('AC');
  } finally { stop(); }
});
