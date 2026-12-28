import { mount } from '@kanso/core';
import { registerKansoElements } from './views/badge-element';
import { AppView } from './views/app';

registerKansoElements();

const root = document.getElementById('app');
if (root) {
  mount(AppView, root);
}
