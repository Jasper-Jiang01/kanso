// Minimal runtime targeted by AOT-compiled output (< 3KB gzipped).
// Strictly contains the Push-Pull Signal kernel and DOM projection runtime.

export {
  createSignal,
  createDerived,
  createEffect,
  batch,
  flushSync,
  untrack,
  createRoot,
  onCleanup,
  getOwner,
  createChildOwner,
  runWithOwner,
  disposeOwner,
  handleError,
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
  _className,
  _style,
  _on,
  _input,
  _mount,
  RawHTML,
  Catch,
  Match,
  List,
  view,
  mount,
  defineElement,
  RENDER_SYMBOL,
  type Renderable,
  type RenderableObject,
} from './dom.js';
