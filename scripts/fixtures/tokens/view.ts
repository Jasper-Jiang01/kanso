import { Column, Text, mount } from '@kanso/core';
import { heading, channel } from './index.js';

export function run(host: HTMLElement) {
  return mount(() => Column(Text(heading), Text(channel)), host);
}
