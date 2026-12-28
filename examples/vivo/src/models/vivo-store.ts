import { model } from '@kanso/core';
import {
  ALL_PRODUCTS,
  SERIES_MENUS,
  type ExploreCardSpec,
  type SeriesKey,
  type SeriesMenuSpec,
  type SeriesProduct,
} from '../data/vivo-data.js';

export interface CartEntry {
  id: string;
  name: string;
  price: number;
  img: string;
  qty: number;
}

export const VivoStore = model({
  // Header & navigation state
  activeSeries: null as SeriesKey | null,
  seriesOffset: 0,
  appQrOpen: false,
  accountMenuOpen: false,
  searchOpen: false,
  searchQuery: '',
  scrolled: false,
  showBackTop: false,

  // Footer social hover state
  hoveredSocialId: null as string | null,

  // Interactive modals / drawers
  selectedProduct: null as SeriesProduct | null,
  selectedExplore: null as ExploreCardSpec | null,
  cartOpen: false,
  cart: [] as CartEntry[],
  feedbackOpen: false,
  feedbackScore: 'up' as 'up' | 'down',
  feedbackText: '',
  toastMessage: '',

  get currentSeriesSpec(): SeriesMenuSpec | null {
    return this.activeSeries ? SERIES_MENUS[this.activeSeries] : null;
  },

  get visibleSeriesProducts(): SeriesProduct[] {
    const spec = this.activeSeries ? SERIES_MENUS[this.activeSeries] : null;
    if (!spec) return [];
    return spec.products.slice(this.seriesOffset, this.seriesOffset + 7);
  },

  get canPrevSeries(): boolean {
    return this.seriesOffset > 0;
  },

  get canNextSeries(): boolean {
    const spec = this.activeSeries ? SERIES_MENUS[this.activeSeries] : null;
    if (!spec) return false;
    return this.seriesOffset + 7 < spec.products.length;
  },

  get headerSolid(): boolean {
    return this.scrolled || this.activeSeries !== null || this.searchOpen;
  },

  get searchResults(): SeriesProduct[] {
    const q = this.searchQuery.trim().toLowerCase();
    if (!q) return [];
    return ALL_PRODUCTS.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.tagline.toLowerCase().includes(q)
    ).slice(0, 6);
  },

  get cartCount(): number {
    return this.cart.reduce((sum, item) => sum + item.qty, 0);
  },

  get cartTotal(): number {
    return this.cart.reduce((sum, item) => sum + item.price * item.qty, 0);
  },

  openSeries(key: SeriesKey) {
    if (this.searchOpen) return;
    if (this.activeSeries !== key) {
      this.activeSeries = key;
      this.seriesOffset = 0;
    }
  },

  closeSeries() {
    this.activeSeries = null;
    this.seriesOffset = 0;
  },

  prevSeriesPage() {
    if (this.seriesOffset > 0) {
      this.seriesOffset = Math.max(0, this.seriesOffset - 1);
    }
  },

  nextSeriesPage() {
    const spec = this.activeSeries ? SERIES_MENUS[this.activeSeries] : null;
    if (spec && this.seriesOffset + 7 < spec.products.length) {
      this.seriesOffset += 1;
    }
  },

  setAppQr(open: boolean) {
    this.appQrOpen = open;
  },

  setAccountMenu(open: boolean) {
    this.accountMenuOpen = open;
  },

  openSearch() {
    this.activeSeries = null;
    this.searchOpen = true;
  },

  closeSearch() {
    this.searchOpen = false;
    this.searchQuery = '';
  },

  setSearchQuery(q: string) {
    this.searchQuery = q;
  },

  syncScroll(y: number) {
    this.scrolled = y > 36;
    this.showBackTop = y > 420;
  },

  setHoveredSocial(id: string | null) {
    this.hoveredSocialId = id;
  },

  openProductById(productId: string) {
    const found = ALL_PRODUCTS.find((p) => p.id === productId) ?? ALL_PRODUCTS[0];
    this.activeSeries = null;
    this.searchOpen = false;
    this.selectedProduct = found;
  },

  openProduct(product: SeriesProduct) {
    this.activeSeries = null;
    this.searchOpen = false;
    this.selectedProduct = product;
  },

  closeProduct() {
    this.selectedProduct = null;
  },

  openExplore(card: ExploreCardSpec) {
    this.selectedExplore = card;
  },

  closeExplore() {
    this.selectedExplore = null;
  },

  addToCart(product: SeriesProduct) {
    const existing = this.cart.find((c) => c.id === product.id);
    if (existing) {
      this.cart = this.cart.map((c) =>
        c.id === product.id ? { ...c, qty: c.qty + 1 } : c
      );
    } else {
      this.cart = [
        ...this.cart,
        {
          id: product.id,
          name: product.name,
          price: product.price,
          img: product.frontImg ?? product.backImg,
          qty: 1,
        },
      ];
    }
    this.selectedProduct = null;
    this.showToast(`已将「${product.name}」加入购物车`);
  },

  removeFromCart(id: string) {
    this.cart = this.cart.filter((c) => c.id !== id);
  },

  toggleCart(open?: boolean) {
    this.cartOpen = open ?? !this.cartOpen;
  },

  openFeedback() {
    this.feedbackOpen = true;
  },

  closeFeedback() {
    this.feedbackOpen = false;
  },

  setFeedbackScore(score: 'up' | 'down') {
    this.feedbackScore = score;
  },

  setFeedbackText(val: string) {
    this.feedbackText = val;
  },

  submitFeedback() {
    this.feedbackOpen = false;
    this.feedbackText = '';
    this.showToast('感谢您的宝贵建议，vivo 官网团队已收到反馈');
  },

  showToast(msg: string) {
    this.toastMessage = msg;
    if (typeof window !== 'undefined') {
      window.setTimeout(() => {
        if (this.toastMessage === msg) {
          this.toastMessage = '';
        }
      }, 2600);
    }
  },
});

export type VivoStoreType = typeof VivoStore;
