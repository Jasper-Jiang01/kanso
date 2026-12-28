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
  type Signal,
  type Owner,
} from './signal';

export {
  _tpl,
  _walk,
  _text,
  _attr,
  _class,
  _className,
  _style,
  _on,
  _mount,
  RawHTML,
  Match,
  List,
  view,
  mount,
  defineElement,
  RENDER_SYMBOL,
  type Renderable,
  type RenderableObject,
} from './dom';
