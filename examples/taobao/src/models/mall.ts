import { model } from '@kanso/core';
import {
  CATEGORIES,
  PRODUCTS,
  PROMO_BANNERS,
  type Product,
} from '../data/catalog';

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
      if (q.tab === 'shop') {
        return p.shop.toLowerCase().includes(kw);
      }
      return (
        p.title.toLowerCase().includes(kw) ||
        p.subtitle.toLowerCase().includes(kw) ||
        p.category.toLowerCase().includes(kw) ||
        p.shop.toLowerCase().includes(kw)
      );
    }
    return true;
  });

  if (q.sort === 'sales') {
    list = [...list].sort((a, b) => b.salesNum - a.salesNum);
  } else if (q.sort === 'priceAsc') {
    list = [...list].sort((a, b) => a.price - b.price);
  } else if (q.sort === 'priceDesc') {
    list = [...list].sort((a, b) => b.price - a.price);
  }
  return list;
}

// Detached State Graph for the entire Taobao Storefront (100% DOM-free & unit-testable)
export const TaobaoMallModel = model({
  searchTab: 'baobei' as SearchTab,
  draftKeyword: '',
  keyword: '',
  activeCategory: 'all',
  sortMode: 'recommend' as SortMode,
  onlyTmall: false,
  onlySubsidy: false,

  bannerIdx: 0,
  countdownSec: 7185, // ~1h 59m 45s
  abortedRequests: 0,

  favorites: [102, 104] as number[],
  vipCouponClaimed: false,

  // Product Detail & SKU Modal state
  detailProductId: null as number | null,
  selectedSkuIdx: 0,
  detailQty: 1,

  // Shopping Cart & Order state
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
})
  .derived((s) => ({
    currentBanner: () => PROMO_BANNERS[s.bannerIdx % PROMO_BANNERS.length],
    countdownParts: () => {
      const total = Math.max(0, s.countdownSec);
      const hh = String(Math.floor(total / 3600)).padStart(2, '0');
      const mm = String(Math.floor((total % 3600) / 60)).padStart(2, '0');
      const ss = String(total % 60).padStart(2, '0');
      return { hh, mm, ss };
    },
    flashSaleProducts: () => PRODUCTS.filter((p) => p.isSubsidy).slice(0, 4),
    detailProduct: () =>
      s.detailProductId != null
        ? PRODUCTS.find((p) => p.id === s.detailProductId) ?? null
        : null,
    cartTotalQty: () => s.cartItems.reduce((sum, item) => sum + item.qty, 0),
    checkedCartItems: () => s.cartItems.filter((item) => item.checked),
    allCartChecked: () =>
      s.cartItems.length > 0 && s.cartItems.every((item) => item.checked),
    rawSubtotal: () =>
      s.cartItems
        .filter((item) => item.checked)
        .reduce((sum, item) => sum + item.unitPrice * item.qty, 0),
  }))
  .derived((s) => ({
    detailUnitPrice: () => {
      const p = s.detailProduct;
      if (!p) return 0;
      const sku = p.skus[s.selectedSkuIdx] ?? p.skus[0];
      return p.price + (sku?.deltaPrice ?? 0);
    },
    // Taobao signature Cross-Store Tiered Promotion: 每满 ¥300 立减 ¥40
    crossStoreDiscount: () => Math.floor(s.rawSubtotal / 300) * 40,
    nextTierGap: () => {
      const rem = s.rawSubtotal % 300;
      return rem === 0 && s.rawSubtotal > 0 ? 0 : 300 - rem;
    },
    couponDiscount: () => (s.vipCouponClaimed && s.rawSubtotal >= 50 ? 25 : 0),
  }))
  .derived((s) => ({
    totalSaved: () => s.crossStoreDiscount + s.couponDiscount,
    finalPayable: () =>
      Math.max(0, s.rawSubtotal - s.crossStoreDiscount - s.couponDiscount),
    activeCategoryName: () =>
      CATEGORIES.find((c) => c.id === s.activeCategory)?.name ?? '全部精选',
  }))
  .resource(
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
        // Realistic fast e-commerce API response (110ms) demonstrating AbortSignal on rapid clicks
        const timer = setTimeout(() => {
          resolve(filterAndSortProducts(query));
        }, 110);

        signal.addEventListener(
          'abort',
          () => {
            clearTimeout(timer);
            TaobaoMallModel.abortedRequests = TaobaoMallModel.abortedRequests + 1;
            reject(new DOMException('Aborted', 'AbortError'));
          },
          { once: true }
        );
      })
  )
  .actions((s) => ({
    showToast: (msg: string) => {
      s.toastMessage = msg;
      setTimeout(() => {
        if (TaobaoMallModel.toastMessage === msg) {
          TaobaoMallModel.toastMessage = '';
        }
      }, 2600);
    },
    setSearchTab: (tab: SearchTab) => {
      s.searchTab = tab;
    },
    setDraftKeyword: (val: string) => {
      s.draftKeyword = val;
    },
    submitSearch: () => {
      s.keyword = s.draftKeyword.trim();
    },
    pickHotKeyword: (word: string) => {
      s.draftKeyword = word;
      s.keyword = word;
      s.activeCategory = 'all';
    },
    clearFilters: () => {
      s.draftKeyword = '';
      s.keyword = '';
      s.activeCategory = 'all';
      s.sortMode = 'recommend';
      s.onlyTmall = false;
      s.onlySubsidy = false;
      s.searchTab = 'baobei';
    },
    selectCategory: (catId: string) => {
      s.activeCategory = catId;
    },
    setSortMode: (mode: SortMode) => {
      s.sortMode = mode;
    },
    toggleOnlyTmall: () => {
      s.onlyTmall = !s.onlyTmall;
    },
    toggleOnlySubsidy: () => {
      s.onlySubsidy = !s.onlySubsidy;
    },
    nextBanner: () => {
      s.bannerIdx = (s.bannerIdx + 1) % PROMO_BANNERS.length;
    },
    prevBanner: () => {
      s.bannerIdx = (s.bannerIdx - 1 + PROMO_BANNERS.length) % PROMO_BANNERS.length;
    },
    setBanner: (idx: number) => {
      s.bannerIdx = idx;
    },
    tickCountdown: () => {
      s.countdownSec = s.countdownSec > 0 ? s.countdownSec - 1 : 7200;
    },
    claimVipCoupon: () => {
      if (!s.vipCouponClaimed) {
        s.vipCouponClaimed = true;
        s.toastMessage = '已领取 88VIP 专享 ¥25 无门槛红包，结算自动抵扣！';
      }
    },
    toggleFavorite: (productId: number) => {
      if (s.favorites.includes(productId)) {
        s.favorites = s.favorites.filter((id) => id !== productId);
      } else {
        s.favorites = [...s.favorites, productId];
      }
    },
    openDetail: (productId: number) => {
      s.detailProductId = productId;
      s.selectedSkuIdx = 0;
      s.detailQty = 1;
    },
    closeDetail: () => {
      s.detailProductId = null;
    },
    selectSku: (idx: number) => {
      s.selectedSkuIdx = idx;
    },
    changeDetailQty: (delta: number) => {
      s.detailQty = Math.max(1, Math.min(99, s.detailQty + delta));
    },
    quickAddToCart: (product: Product, skuIdx = 0, qty = 1) => {
      const sku = product.skus[skuIdx] ?? product.skus[0];
      const key = `${product.id}::${skuIdx}`;
      const unitPrice = product.price + (sku?.deltaPrice ?? 0);
      const existingIdx = s.cartItems.findIndex((c) => c.key === key);
      if (existingIdx >= 0) {
        const next = [...s.cartItems];
        const row = next[existingIdx];
        next[existingIdx] = { ...row, qty: row.qty + qty, checked: true };
        s.cartItems = next;
      } else {
        s.cartItems = [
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
          ...s.cartItems,
        ];
      }
      s.detailProductId = null;
      s.toastMessage = `已加入购物车：${product.title.slice(0, 14)}... ×${qty}`;
    },
    openCart: () => {
      s.cartOpen = true;
    },
    closeCart: () => {
      s.cartOpen = false;
    },
    toggleCartItem: (key: string) => {
      s.cartItems = s.cartItems.map((item) =>
        item.key === key ? { ...item, checked: !item.checked } : item
      );
    },
    toggleAllCart: () => {
      const nextChecked = !s.allCartChecked;
      s.cartItems = s.cartItems.map((item) => ({ ...item, checked: nextChecked }));
    },
    updateCartQty: (key: string, delta: number) => {
      s.cartItems = s.cartItems.map((item) =>
        item.key === key ? { ...item, qty: Math.max(1, item.qty + delta) } : item
      );
    },
    removeCartItem: (key: string) => {
      s.cartItems = s.cartItems.filter((item) => item.key !== key);
    },
    checkoutOrder: () => {
      const selected = s.cartItems.filter((item) => item.checked);
      if (selected.length === 0) return;
      const paid = s.finalPayable;
      const count = selected.reduce((n, item) => n + item.qty, 0);
      s.cartItems = s.cartItems.filter((item) => !item.checked);
      s.pendingShipCount = s.pendingShipCount + 1;
      s.cartOpen = false;
      s.toastMessage = `下单成功！共 ${count} 件宝贝，实付 ¥${paid}，已转入「待发货」`;
    },
  }));
