// Minimal runtime targeted by AOT-compiled output (< 3KB gzipped).
// Strictly contains the Push-Pull Signal kernel and DOM projection runtime.

export {
  _host,
  createSignal,
  createDerived,
  createEffect,
  batch,
  untrack,
  onCleanup,
  createChildOwner,
  runWithOwner,
  disposeOwner,
  type Signal,
  type Owner,
  type ErrorHandler,
} from './signal.js';

export {
  _tpl,
  _walk,
  _text,
  _attr,
  _class,
  _style,
  _on,
  _input,
  _mount,
  Match,
  List,
  mount,
  RENDER_SYMBOL,
  type Renderable,
  type RenderableObject,
  type ReactiveItem,
} from './dom.js';
