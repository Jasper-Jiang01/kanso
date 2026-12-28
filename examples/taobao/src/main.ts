import {
  Badge,
  Box,
  Column,
  Divider,
  Row,
  Text,
  defineTheme,
  mount,
  onCleanup,
  setTheme,
  view,
} from '@kanso/core';
import { mountDevtools } from '@kanso/devtools';
import { kansoStats } from 'virtual:kanso-stats';
import { TaobaoMallModel } from './models/mall';
import { MainSearchHeader, TopUtilityBar } from './views/header';
import { HeroSection } from './views/hero';
import { ProductFeedSection } from './views/feed';
import { FloatingToastPortal, ProductSkuDialog, ShoppingCartDialog } from './views/modals';

// Configure authentic Taobao Warm Light Mode + Dark Mode tokens
defineTheme({
  light: {
    bg: '#f4f4f5',
    surface: '#ffffff',
    panel: '#f8f9fa',
    subtle: '#f1f3f5',
    elevated: '#ffffff',
    border: '#e5e7eb',
    text: '#111827',
    muted: '#6b7280',
    primary: '#ff5000',
    primaryFg: '#ffffff',
    danger: '#ff0036',
    success: '#059669',
  },
  dark: {
    bg: '#0f1115',
    surface: '#181b22',
    panel: '#13161c',
    subtle: '#222733',
    elevated: '#1e232e',
    border: '#2e3545',
    text: '#f3f4f6',
    muted: '#9ca3af',
    primary: '#ff6a00',
    primaryFg: '#ffffff',
    danger: '#ff2e55',
    success: '#10b981',
  },
});
setTheme('light');

// Minimal top-layer toast positioning injected once
const toastStyle = document.createElement('style');
toastStyle.textContent = `.kanso-toast-pill{position:fixed;top:58px;left:50%;transform:translateX(-50%);z-index:9999}`;
document.head.appendChild(toastStyle);

const TaobaoApp = view(TaobaoMallModel, (m) => {
  const timer = setInterval(() => m.tickCountdown(), 1000);
  onCleanup(() => clearInterval(timer));

  return Column({ gap: 0 }).children(
    TopUtilityBar(),
    MainSearchHeader(),
    HeroSection(),
    ProductFeedSection(),
    ProductSkuDialog(),
    ShoppingCartDialog(),
    FloatingToastPortal()
  );
});

// Avoid undefined helper on footer: render footer cleanly inside TaobaoApp!
const FullPage = view(() =>
  Column({ gap: 0 }).children(
    TaobaoApp(),
    Box()
      .padY(28)
      .padX(20)
      .children(
        Column({ gap: 10, align: 'center' })
          .maxWidth(1220)
          .center()
          .children(
            Divider(),
            Row({ gap: 10, align: 'center', wrap: true }).children(
              Badge('Kanso 架构实战验收案例 · 淘宝商城还原').bg('#fff1e6').color('#ff5000'),
              Badge(`提取 <template>: ${kansoStats.templatesExtracted}`).mono(),
              Badge(`蒸发静态节点: ${kansoStats.staticNodesEvaporated}`).mono(),
              Badge(`动态槽位: ${kansoStats.dynamicSlotsBound}`).mono(),
              Badge(`原子 CSS 规则: ${kansoStats.atomicRulesGenerated}`).mono()
            ),
            Text('100% 标准 TypeScript 空间原语构建 · 无 JSX · 无 HTML 模板 · 右下角可开启 Kanso DevTools 时间旅行')
              .font(12)
              .tone('muted')
          )
      )
  )
);

const root = document.getElementById('app');
if (root) {
  mount(FullPage, root);
  mountDevtools({
    models: { TaobaoMall: TaobaoMallModel },
  });
}
