import { model } from '@kanso/core';
import { byId, campaigns, products, type Group } from './catalog.js';

type Panel = 'search' | 'details' | 'buy' | 'cart' | 'review' | 'done' | 'service' | 'menu' | '';
type Line = { key: string; id: string; version: number; qty: number };
export function lineTotal(line: Line) {
  const p = byId(line.id);
  return (p.price + p.options[line.version].extra) * line.qty;
}
export const shop = model({
  slide: 0,
  group: '推荐' as Group | '推荐',
  panel: '' as Panel,
  query: '',
  productId: products[0].id,
  version: 0,
  cart: [] as Line[],
  get hero() { return campaigns[this.slide]; },
  get current() { return byId(this.productId); },
  get price(): number { return this.current.price + this.current.options[this.version].extra; },
  get shown() {
    if (this.group === '推荐') return products.slice(0, 4);
    return this.group === '全部产品' ? products : products.filter(p => p.group === this.group);
  },
  get matches() {
    const term = this.query.toLowerCase().replace(/\s+/g, '');
    return !term ? products.slice(0, 4) : products.filter(p =>
      (p.name + p.group + p.caption).toLowerCase().replace(/\s+/g, '').includes(term));
  },
  get count(): number { return this.cart.reduce((sum: number, row: Line) => sum + row.qty, 0); },
  get total(): number { return this.cart.reduce((sum: number, row: Line) => sum + lineTotal(row), 0); },
  show(panel: Panel) {
    if (panel === 'search') this.query = '';
    this.panel = panel;
  },
  browse(group: Group | '推荐') {
    this.panel = '';
    this.group = group;
    requestAnimationFrame(() => {
      if (group === '推荐') window.scrollTo(0, 0);
      else document.getElementById('catalog')?.scrollIntoView();
    });
  },
  turn(delta: number) {
    this.slide = (this.slide + delta + campaigns.length) % campaigns.length;
  },
  select(id: string, panel: 'details' | 'buy' = 'details') {
    this.productId = id;
    this.version = 0;
    this.panel = panel;
  },
  add() {
    const key = this.productId + ':' + this.version;
    const row = this.cart.find(r => r.key === key);
    if (row) row.qty = Math.min(999, row.qty + 1);
    else this.cart = [...this.cart, { id: this.productId, version: this.version, key, qty: 1 }];
    this.panel = 'cart';
  },
  change(key: string, delta: number) {
    const row = this.cart.find(r => r.key === key);
    if (!row) return;
    if (row.qty + delta <= 0) this.cart = this.cart.filter(r => r.key !== key);
    else row.qty = Math.min(999, row.qty + delta);
  },
  finish() {
    this.cart = [];
    this.panel = 'done';
  },
}).persist('kanso.vivo.cart.v1', { pick: ['cart'] });

// Never trust prices, obsolete SKUs or quantities from a previous catalog.
const seen = new Set<string>();
shop.cart = Array.isArray(shop.cart) ? shop.cart.filter(r => {
  if (!r || !Number.isSafeInteger(r.qty) || r.qty < 1 || r.qty > 999 ||
      !Number.isInteger(r.version) || !byId(r.id)?.options[r.version] ||
      r.key !== r.id + ':' + r.version || seen.has(r.key)) return false;
  seen.add(r.key);
  return true;
}) : [];
