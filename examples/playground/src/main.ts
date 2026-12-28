import { mount } from '@kanso/core';
import { PlaygroundApp } from './app';

const root = document.getElementById('app');
if (root) {
  mount(PlaygroundApp, root);
}
