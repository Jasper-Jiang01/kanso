import { mount } from '@kanso/core';
import { mountDevtools } from '@kanso/devtools';
import { WorkbenchModel } from './models/workbench';
import { registerKansoElements } from './views/badge-element';
import { AppView } from './views/app';

registerKansoElements();

const root = document.getElementById('app');
if (root) {
  mount(AppView, root);
  mountDevtools({ models: { workbench: WorkbenchModel } });
}
