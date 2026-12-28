import { Row, Text as Copy, Badge, Column } from '@kanso/core';
import { product, active } from './tokens.js';

// Retaining the import must preserve module initialization even if no call remains.
const state = globalThis as typeof globalThis & { viewLoads?: number };
state.viewLoads = (state.viewLoads ?? 0) + 1;

export function Heading() {
  return Row({ gap: 6 }, Copy(product).bold(), Badge(active)).pad(4);
}
export const Details = () => Column(Copy('Local'), Copy('Private')).pad(2);
export default () => Copy('Overview').color('#1565c0');
