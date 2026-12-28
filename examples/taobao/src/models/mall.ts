import { model } from '@kanso/core';
import { CATEGORIES, PRODUCTS, PROMO_BANNERS, type Product } from '../data/catalog';

export type SearchTab = 'baobei' | 'tmall' | 'shop';
export type SortMode = 'recommend' | 'sales' | 'priceAsc' | 'priceDesc';

export interface CartItem {
  key: string;
  productId: number;
  title: string;
  shop: string;
  skuLabel: string;
  unitPrice: number;
  coverSvg: string;
  qty: number;
  checked: boolean;
}

export interface FeedQueryKey {
  tab: SearchTab;
  category: string;
  keyword: string;
  sort: SortMode;
  onlyTmall: boolean;
  onlySubsidy: boolean;
}

function filterAndSortProducts(q: FeedQueryKey): Product[] {
  const kw = q.keyword.trim().toLowerCase();
  let list = PRODUCTS.filter((p) => {
    if (q.tab === 'tmall' && !p.isTmall) return false;
    if (q.onlyTmall && !p.isTmall) return false;
    if (q.onlySubsidy && !p.isSubsidy) return false;
    if (q.category !== 'all' && p.category !== q.category) return false;
    if (kw) {
      if (q.tab === 'shop') return p.shop.toLowerCase().includes(kw);
      return (
        p.title.toLowerCase().includes(kw) ||
        p.subtitle.toLowerCase().includes(kw) ||
        p.category.toLowerCase().includes(kw) ||
        p.shop.toLowerCase().includes(kw)
      );
    }
    return true;
  });

  if (q.sort === 'sales') return [...list].sort((a, b) => b.salesNum - a.salesNum);
  if (q.sort === 'priceAsc') return [...list].sort((a, b) => a.price - b.price);
  if (q.sort === 'priceDesc') return [...list].sort((a, b) => b.price - a.price);
  return list;
}

// Pythonic flat State Graph: plain fields = Signals, `get` = lazy cached Derived, methods = batched Actions
export const TaobaoMallModel = model({
  searchTab: 'baobei' as SearchTab,
  draftKeyword: '',
  keyword: '',
  activeCategory: 'all',
  sortMode: 'recommend' as SortMode,
  onlyTmall: false,
  onlySubsidy: false,

  bannerIdx: 0,
  countdownSec: 7185,
  abortedRequests: 0,

  favorites: [102, 104] as number[],
  vipCouponClaimed: false,

  detailProductId: null as number | null,
  selectedSkuIdx: 0,
  detailQty: 1,

  cartOpen: false,
  cartItems: [
    {
      key: '102::0',
      productId: 102,
      title: PRODUCTS[1].title,
      shop: PRODUCTS[1].shop,
      skuLabel: PRODUCTS[1].skus[0].label,
      unitPrice: PRODUCTS[1].price,
      coverSvg: PRODUCTS[1].coverSvg,
      qty: 1,
      checked: true,
    },
    {
      key: '109::0',
      productId: 109,
      title: PRODUCTS[8].title,
      shop: PRODUCTS[8].shop,
      skuLabel: PRODUCTS[8].skus[0].label,
      unitPrice: PRODUCTS[8].price,
      coverSvg: PRODUCTS[8].coverSvg,
      qty: 2,
      checked: true,
    },
  ] as CartItem[],

  pendingPayCount: 0,
  pendingShipCount: 2,
  pendingRecvCount: 1,
  pendingRateCount: 4,
  toastMessage: '',

  // --- Derived properties (auto-memoized Push-Pull Signals, read each other freely via `this`) ---
  get currentBanner() {
    return PROMO_BANNERS[this.bannerIdx % PROMO_BANNERS.length];
  },
  get countdownParts() {
    const total = Math.max(0, this.countdownSec);
    return {
      hh: String(Math.floor(total / 3600)).padStart(2, '0'),
      mm: String(Math.floor((total % 3600) / 60)).padStart(2, '0'),
      ss: String(total % 60).padStart(2, '0'),
    };
  },
  get flashSaleProducts() {
    return PRODUCTS.filter((p) => p.isSubsidy).slice(0, 4);
  },
  get activeCategoryName() {
    return CATEGORIES.find((c) => c.id === this.activeCategory)?.name ?? '全部精选';
  },
  get detailProduct(): Product | null {
    return this.detailProductId != null
      ? PRODUCTS.find((p) => p.id === this.detailProductId) ?? null
      : null;
  },
  get detailUnitPrice(): number {
    const p = this.detailProduct;
    if (!p) return 0;
    const sku = p.skus[this.selectedSkuIdx] ?? p.skus[0];
    return p.price + (sku?.deltaPrice ?? 0);
  },
  get cartTotalQty(): number {
    return this.cartItems.reduce((sum, item) => sum + item.qty, 0);
  },
  get checkedCartItems(): CartItem[] {
    return this.cartItems.filter((item) => item.checked);
  },
  get allCartChecked(): boolean {
    return this.cartItems.length > 0 && this.cartItems.every((item) => item.checked);
  },
  get rawSubtotal(): number {
    return this.checkedCartItems.reduce((sum, item) => sum + item.unitPrice * item.qty, 0);
  },
  get crossStoreDiscount(): number {
    return Math.floor(this.rawSubtotal / 300) * 40;
  },
  get nextTierGap(): number {
    const rem = this.rawSubtotal % 300;
    return rem === 0 && this.rawSubtotal > 0 ? 0 : 300 - rem;
  },
  get couponDiscount(): number {
    return this.vipCouponClaimed && this.rawSubtotal >= 50 ? 25 : 0;
  },
  get totalSaved(): number {
    return this.crossStoreDiscount + this.couponDiscount;
  },
  get finalPayable(): number {
    return Math.max(0, this.rawSubtotal - this.totalSaved);
  },

  // --- Action methods (auto-bound `this` & auto-batched Signal writes) ---
  showToast(msg: string) {
    this.toastMessage = msg;
    setTimeout(() => {
      if (this.toastMessage === msg) this.toastMessage = '';
    }, 2600);
  },
  setSearchTab(tab: SearchTab) {
    this.searchTab = tab;
  },
  setDraftKeyword(val: string) {
    this.draftKeyword = val;
  },
  submitSearch() {
    this.keyword = this.draftKeyword.trim();
  },
  pickHotKeyword(word: string) {
    this.draftKeyword = word;
    this.keyword = word;
    this.activeCategory = 'all';
  },
  clearFilters() {
    this.draftKeyword = '';
    this.keyword = '';
    this.activeCategory = 'all';
    this.sortMode = 'recommend';
    this.onlyTmall = false;
    this.onlySubsidy = false;
    this.searchTab = 'baobei';
  },
  selectCategory(catId: string) {
    this.activeCategory = catId;
  },
  setSortMode(mode: SortMode) {
    this.sortMode = mode;
  },
  toggleOnlyTmall() {
    this.onlyTmall = !this.onlyTmall;
  },
  toggleOnlySubsidy() {
    this.onlySubsidy = !this.onlySubsidy;
  },
  nextBanner() {
    this.bannerIdx = (this.bannerIdx + 1) % PROMO_BANNERS.length;
  },
  prevBanner() {
    this.bannerIdx = (this.bannerIdx - 1 + PROMO_BANNERS.length) % PROMO_BANNERS.length;
  },
  setBanner(idx: number) {
    this.bannerIdx = idx;
  },
  tickCountdown() {
    this.countdownSec = this.countdownSec > 0 ? this.countdownSec - 1 : 7200;
  },
  claimVipCoupon() {
    if (!this.vipCouponClaimed) {
      this.vipCouponClaimed = true;
      this.showToast('已领取 88VIP 专享 ¥25 无门槛红包，结算自动抵扣！');
    }
  },
  toggleFavorite(productId: number) {
    this.favorites = this.favorites.includes(productId)
      ? this.favorites.filter((id) => id !== productId)
      : [...this.favorites, productId];
  },
  openDetail(productId: number) {
    this.detailProductId = productId;
    this.selectedSkuIdx = 0;
    this.detailQty = 1;
  },
  closeDetail() {
    this.detailProductId = null;
  },
  selectSku(idx: number) {
    this.selectedSkuIdx = idx;
  },
  changeDetailQty(delta: number) {
    this.detailQty = Math.max(1, Math.min(99, this.detailQty + delta));
  },
  quickAddToCart(product: Product, skuIdx = 0, qty = 1) {
    const sku = product.skus[skuIdx] ?? product.skus[0];
    const key = `${product.id}::${skuIdx}`;
    const unitPrice = product.price + (sku?.deltaPrice ?? 0);
    const existingIdx = this.cartItems.findIndex((c) => c.key === key);
    if (existingIdx >= 0) {
      const next = [...this.cartItems];
      const row = next[existingIdx];
      next[existingIdx] = { ...row, qty: row.qty + qty, checked: true };
      this.cartItems = next;
    } else {
      this.cartItems = [
        {
          key,
          productId: product.id,
          title: product.title,
          shop: product.shop,
          skuLabel: sku?.label ?? '默认规格',
          unitPrice,
          coverSvg: product.coverSvg,
          qty,
          checked: true,
        },
        ...this.cartItems,
      ];
    }
    this.detailProductId = null;
    this.showToast(`已加入购物车：${product.title.slice(0, 14)}... ×${qty}`);
  },
  openCart() {
    this.cartOpen = true;
  },
  closeCart() {
    this.cartOpen = false;
  },
  toggleCartItem(key: string) {
    this.cartItems = this.cartItems.map((item) =>
      item.key === key ? { ...item, checked: !item.checked } : item
    );
  },
  toggleAllCart() {
    const nextChecked = !this.allCartChecked;
    this.cartItems = this.cartItems.map((item) => ({ ...item, checked: nextChecked }));
  },
  updateCartQty(key: string, delta: number) {
    this.cartItems = this.cartItems.map((item) =>
      item.key === key ? { ...item, qty: Math.max(1, item.qty + delta) } : item
    );
  },
  removeCartItem(key: string) {
    this.cartItems = this.cartItems.filter((item) => item.key !== key);
  },
  checkoutOrder() {
    const selected = this.checkedCartItems;
    if (selected.length === 0) return;
    const paid = this.finalPayable;
    const count = selected.reduce((n, item) => n + item.qty, 0);
    this.cartItems = this.cartItems.filter((item) => !item.checked);
    this.pendingShipCount += 1;
    this.cartOpen = false;
    this.showToast(`下单成功！共 ${count} 件宝贝，实付 ¥${paid}，已转入「待发货」`);
  },
}).resource(
  'feed',
  (s): FeedQueryKey => ({
    tab: s.searchTab,
    category: s.activeCategory,
    keyword: s.keyword,
    sort: s.sortMode,
    onlyTmall: s.onlyTmall,
    onlySubsidy: s.onlySubsidy,
  }),
  (query, { signal }) =>
    new Promise<Product[]>((resolve, reject) => {
      const timer = setTimeout(() => resolve(filterAndSortProducts(query)), 110);
      signal.addEventListener(
        'abort',
        () => {
          clearTimeout(timer);
          TaobaoMallModel.abortedRequests += 1;
          reject(new DOMException('Aborted', 'AbortError'));
        },
        { once: true }
      );
    })
);
