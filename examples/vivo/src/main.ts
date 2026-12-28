import { mount } from '@kanso/core';
import { VivoStore } from './models/vivo-store.js';
import { VivoApp } from './views/app.js';

const root = document.getElementById('app');
if (!root) throw new Error('Missing #app mount root');

window.addEventListener(
  'scroll',
  () => {
    VivoStore.syncScroll(window.scrollY);
  },
  { passive: true }
);

mount(VivoApp, root);
