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
  Row({ justify: 'between', align: 'center' })
    .sticky(0)
    .bg('var(--k-surface)')
    .border('1px solid var(--k-border)')
    .padX(20)
    .padY(6)
    .children(
      Row({ gap: 14, align: 'center', wrap: true }).children(
        Text('中国大陆').font(12).tone('muted'),
        Text('Hi，简素体验官').font(12).bold().color('#ff5000'),
        Badge('88VIP').bg('#1c1917').color('#fcd34d'),
        Popover({
          label: '📱 手机逛淘宝',
          variant: 'ghost',
          content: () =>
            Column({ gap: 6, pad: 6 }).width(200).children(
              Text('淘宝 App 扫码体验').bold().font(13),
              Text('当前页面由 Kanso 纯 TS 零 JSX 架构驱动，无虚拟 DOM、无 CSS 文件。')
                .font(12)
                .tone('muted'),
              Badge(
                `AOT 模板: ${kansoStats.templatesExtracted} · 蒸发节点: ${kansoStats.staticNodesEvaporated}`
              ).mono()
            ),
        })
      ),

      Row({ gap: 12, align: 'center', wrap: true }).children(
        Text(() =>
          m.crossStoreDiscount > 0
            ? `🔥 已触发跨店满减 -¥${m.crossStoreDiscount}`
            : `🔥 跨店每满 ¥300 减 ¥40（还差 ¥${m.nextTierGap}）`
        )
          .font(12)
          .color('#ff0036')
          .bold(),

        Button(() => `♥ 收藏夹 (${m.favorites.length})`)
          .variant('ghost')
          .onPress(() => m.showToast(`当前共收藏 ${m.favorites.length} 件心仪宝贝`)),

        Button(() => `🛒 购物车 (${m.cartTotalQty})`)
          .variant('primary')
          .id('open-cart-btn')
          .onPress(m.openCart),

        Button(() => (getTheme() === 'light' ? '🌙 深色' : '☀️ 浅色'))
          .variant('secondary')
          .onPress(() => {
            toggleTheme();
          })
      )
    )
);

export const MainSearchHeader = view(TaobaoMallModel, (m) =>
  Box()
    .bg('var(--k-surface)')
    .padY(18)
    .padX(20)
    .shadow('0 2px 10px rgba(0,0,0,0.03)')
    .children(
      Row({ gap: 24, align: 'center', justify: 'between' })
        .maxWidth(1220)
        .center()
        .wrap()
        .children(
          // 1. Taobao Brand Logo Block
          Column({ gap: 2 })
            .shrink(0)
            .pointer()
            .onPress(m.clearFilters)
            .children(
              Row({ gap: 8, align: 'center' }).children(
                Text('淘宝').font(32).bold().color('#ff5000'),
                Badge('Kanso Edition').bg('#fff1e6').color('#ff5000')
              ),
              Text('Taobao.com · 淘！我喜欢').font(12).color('#ff5000').bold()
            ),

          // 2. Center Search Tabs + Orange Capsule Input + Hot Keywords
          Column({ gap: 8 })
            .grow()
            .maxWidth(680)
            .children(
              // Baobei / Tmall / Shop Tabs
              Row({ gap: 6 }).padX(12).children(
                ...SEARCH_TABS.map((t) =>
                  Box()
                    .padX(14)
                    .padY(4)
                    .radius(999)
                    .pointer()
                    .bg(() =>
                      m.searchTab === t.id
                        ? t.id === 'tmall'
                          ? '#ff0036'
                          : '#ff5000'
                        : 'transparent'
                    )
                    .color(() => (m.searchTab === t.id ? '#ffffff' : 'var(--k-text)'))
                    .onPress(() => m.setSearchTab(t.id))
                    .children(Text(t.label).font(13).bold())
                )
              ),

              // Signature 2px Orange Pill Search Capsule
              Form()
                .onSubmit(() => m.submitSearch())
                .children(
                  Row({ align: 'center', gap: 0 })
                    .border('2px solid #ff5000')
                    .radius(999)
                    .pad(3)
                    .bg('var(--k-surface)')
                    .children(
                      Text('🔍').padX(12).font(15),
                      Input()
                        .id('taobao-search-input')
                        .grow()
                        .border('none')
                        .bg('transparent')
                        .placeholder('搜索 宝贝 / 机械键盘 / 咖啡机 / 冲锋衣（原生中文 IME 保护）...')
                        .value(() => m.draftKeyword)
                        .onInput(m.setDraftKeyword),
                      MatchResetBtn(m),
                      Button('搜 索')
                        .type('submit')
                        .id('taobao-search-submit')
                        .round('full')
                        .padX(26)
                        .padY(9)
                        .border('none')
                        .bg('linear-gradient(90deg, #ff9000 0%, #ff5000 100%)')
                        .color('#ffffff')
                        .font(15)
                        .bold()
                    )
                ),

              // Hot Search Tags Row
              Row({ gap: 8, wrap: true }).padX(10).children(
                ...HOT_KEYWORDS.map((hk) =>
                  Row({ gap: 3, align: 'center' })
                    .pointer()
                    .padX(8)
                    .padY(2)
                    .radius(999)
                    .bg('var(--k-subtle)')
                    .hover({ color: '#ff5000' })
                    .onPress(() => m.pickHotKeyword(hk.word))
                    .children(
                      Text(hk.word)
                        .font(12)
                        .color(hk.hot ? '#ff5000' : 'var(--k-muted)'),
                      hk.hot ? Text('热').font(10).bold().color('#ff0036') : null
                    )
                )
              )
            ),

          // 3. Right Assurance Promo Mini-Card
          Column({ gap: 4, pad: 12, align: 'center' })
            .shrink(0)
            .surface('panel')
            .border('1px solid #ffd8bf')
            .radius(12)
            .md({ hide: false })
            .children(
              Badge('百亿补贴 · 正品险').bg('#ff0036').color('#ffffff'),
              Text('官方直降 · 买贵必赔').font(12).bold(),
              Text(() => `AbortSignal 已护航拦截 ${m.abortedRequests} 次旧请求`)
                .font(11)
                .mono()
                .tone('muted')
            )
        )
    )
);

function MatchResetBtn(m: typeof TaobaoMallModel) {
  return Button('清空')
    .variant('ghost')
    .onPress(m.clearFilters);
}
