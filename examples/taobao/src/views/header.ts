import {
  Badge,
  Box,
  Button,
  Column,
  Form,
  Input,
  Popover,
  Row,
  Text,
  getTheme,
  toggleTheme,
  view,
} from '@kanso/core';
import { kansoStats } from 'virtual:kanso-stats';
import { HOT_KEYWORDS } from '../data/catalog';
import { TaobaoMallModel, type SearchTab } from '../models/mall';

const SEARCH_TABS: Array<{ id: SearchTab; label: string }> = [
  { id: 'baobei', label: '宝贝' },
  { id: 'tmall', label: '天猫' },
  { id: 'shop', label: '店铺' },
];

export const TopUtilityBar = view(TaobaoMallModel, (m) =>
  Row(
    Row(
      { gap: 14, wrap: true },
      Text('中国大陆').font(12).muted(),
      Text('Hi，简素体验官').font(12).bold().color('#ff5000'),
      Badge('88VIP').bg('#1c1917').color('#fcd34d'),
      Popover({
        label: '📱 手机逛淘宝',
        variant: 'ghost',
        content: () =>
          Column(
            { gap: 6, pad: 6 },
            Text('淘宝 App 扫码体验').bold().font(13),
            Text('当前页面由 Kanso 纯 TS 说话式架构驱动，无 JSX、无虚拟 DOM、无 CSS 文件。')
              .font(12)
              .muted(),
            Badge(
              `AOT 模板: ${kansoStats.templatesExtracted} · 蒸发节点: ${kansoStats.staticNodesEvaporated}`
            ).mono()
          ).width(200),
      })
    ).middle(),

    Row(
      { gap: 12, wrap: true },
      Text(
        m.crossStoreDiscount > 0
          ? `🔥 已触发跨店满减 -¥${m.crossStoreDiscount}`
          : `🔥 跨店每满 ¥300 减 ¥40（还差 ¥${m.nextTierGap}）`
      )
        .font(12)
        .color('#ff0036')
        .bold(),

      Button(`♥ 收藏夹 (${m.favorites.length})`)
        .ghost()
        .click(() => m.showToast(`当前共收藏 ${m.favorites.length} 件心仪宝贝`)),

      Button(`🛒 购物车 (${m.cartTotalQty})`)
        .primary()
        .id('open-cart-btn')
        .click(m.openCart),

      Button(getTheme() === 'light' ? '🌙 深色' : '☀️ 浅色')
        .secondary()
        .click(() => toggleTheme())
    ).middle()
  )
    .between()
    .sticky(0)
    .bg('var(--k-surface)')
    .border('1px solid var(--k-border)')
    .padX(20)
    .padY(6)
);

export const MainSearchHeader = view(TaobaoMallModel, (m) =>
  Box(
    Row(
      { gap: 24 },
      // 1. Taobao Brand Logo
      Column(
        { gap: 2 },
        Row(
          { gap: 8 },
          Text('淘宝').font(32).bold().color('#ff5000'),
          Badge('Kanso Edition').bg('#fff1e6').color('#ff5000')
        ).middle(),
        Text('Taobao.com · 淘！我喜欢').font(12).color('#ff5000').bold()
      )
        .shrink(0)
        .pointer()
        .click(m.clearFilters),

      // 2. Center Search Tabs + Orange Capsule + Hot Keywords
      Column(
        { gap: 8 },
        Row(
          { gap: 6 },
          ...SEARCH_TABS.map((t) =>
            Box(Text(t.label).font(13).bold())
              .padX(14)
              .padY(4)
              .pill()
              .pointer()
              .bg(
                m.searchTab === t.id
                  ? t.id === 'tmall'
                    ? '#ff0036'
                    : '#ff5000'
                  : 'transparent'
              )
              .color(m.searchTab === t.id ? '#ffffff' : 'var(--k-text)')
              .click(() => m.setSearchTab(t.id))
          )
        ).padX(12),

        Form(
          Row(
            Text('🔍').padX(12).font(15),
            Input()
              .id('taobao-search-input')
              .grow()
              .border('none')
              .bg('transparent')
              .placeholder('搜索 宝贝 / 机械键盘 / 咖啡机 / 冲锋衣（原生中文 IME 保护）...')
              .value(m.draftKeyword)
              .onInput(m.setDraftKeyword),
            Button('清空').ghost().click(m.clearFilters),
            Button('搜 索')
              .type('submit')
              .id('taobao-search-submit')
              .pill()
              .padX(26)
              .padY(9)
              .border('none')
              .bg('linear-gradient(90deg, #ff9000 0%, #ff5000 100%)')
              .color('#ffffff')
              .font(15)
              .bold()
          )
            .middle()
            .border('2px solid #ff5000')
            .pill()
            .pad(3)
            .bg('var(--k-surface)')
        ).onSubmit(m.submitSearch),

        Row(
          { gap: 8, wrap: true },
          ...HOT_KEYWORDS.map((hk) =>
            Row(
              { gap: 3 },
              Text(hk.word)
                .font(12)
                .color(hk.hot ? '#ff5000' : 'var(--k-muted)'),
              hk.hot ? Text('热').font(10).bold().color('#ff0036') : null
            )
              .middle()
              .pointer()
              .padX(8)
              .padY(2)
              .pill()
              .bg('var(--k-subtle)')
              .hover({ color: '#ff5000' })
              .click(() => m.pickHotKeyword(hk.word))
          )
        ).padX(10)
      )
        .grow()
        .maxWidth(680),

      // 3. Right Assurance Promo Mini-Card
      Column(
        { gap: 4, pad: 12, align: 'center' },
        Badge('百亿补贴 · 正品险').bg('#ff0036').color('#ffffff'),
        Text('官方直降 · 买贵必赔').font(12).bold(),
        Text(`AbortSignal 已护航拦截 ${m.abortedRequests} 次旧请求`).font(11).mono().muted()
      )
        .shrink(0)
        .panel()
        .border('1px solid #ffd8bf')
        .radius(12)
    )
      .between()
      .wrap()
      .maxWidth(1220)
      .center()
  )
    .bg('var(--k-surface)')
    .padY(18)
    .padX(20)
    .shadow('0 2px 10px rgba(0,0,0,0.03)')
);
