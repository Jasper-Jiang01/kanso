import {
  Badge,
  Box,
  Button,
  Checkbox,
  Column,
  Grid,
  Image,
  Label,
  List,
  Match,
  Row,
  Text,
  view,
} from '@kanso/core';
import type { Product } from '../data/catalog';
import { TaobaoMallModel, type SortMode } from '../models/mall';

const SORT_OPTIONS: Array<{ id: SortMode; label: string }> = [
  { id: 'recommend', label: '综合推荐' },
  { id: 'sales', label: '销量优先' },
  { id: 'priceAsc', label: '价格 ↑' },
  { id: 'priceDesc', label: '价格 ↓' },
];

export const ProductFeedSection = view(TaobaoMallModel, (m) =>
  Column({ gap: 16 })
    .maxWidth(1220)
    .center()
    .padX(20)
    .padY(8)
    .children(
      // 1. Filter & Sort Control Bar
      Row({ justify: 'between', align: 'center', wrap: true, gap: 12 })
        .surface('card')
        .padX(18)
        .padY(12)
        .children(
          Row({ gap: 10, align: 'center', wrap: true }).children(
            Text('猜你喜欢').font(20).bold().color('#ff5000'),
            Badge(() => m.activeCategoryName).bg('#fff1e6').color('#ff5000'),
            Match(() => Boolean(m.keyword), {
              then: () =>
                Badge(() => `关键词: "${m.keyword}"`)
                  .bg('#fee2e2')
                  .color('#dc2626'),
            })
          ),

          Row({ gap: 12, align: 'center', wrap: true }).children(
            // Sort Pills
            Row({ gap: 4 }).children(
              ...SORT_OPTIONS.map((opt) =>
                Button(opt.label)
                  .padX(12)
                  .padY(5)
                  .bg(() => (m.sortMode === opt.id ? '#ff5000' : 'var(--k-subtle)'))
                  .color(() => (m.sortMode === opt.id ? '#ffffff' : 'var(--k-text)'))
                  .border('none')
                  .onPress(() => m.setSortMode(opt.id))
              )
            ),

            // Checkboxes: Tmall & 百亿补贴
            Label().children(
              Checkbox()
                .id('filter-tmall-cb')
                .checked(() => m.onlyTmall)
                .onChange(() => m.toggleOnlyTmall()),
              Text('仅看天猫').font(13)
            ),
            Label().children(
              Checkbox()
                .id('filter-subsidy-cb')
                .checked(() => m.onlySubsidy)
                .onChange(() => m.toggleOnlySubsidy()),
              Text('百亿补贴').font(13).color('#ff0036').bold()
            )
          )
        ),

      // 2. Async Resource Feed with Automatic AbortSignal Race Protection
      Match(m.feed, {
        loading: () =>
          Column({ align: 'center', justify: 'center', gap: 10, pad: 48 })
            .surface('card')
            .children(
              Badge('正在为您精选好物...').bg('#fff1e6').color('#ff5000'),
              Text('Kanso $resource 异步状态机加载中（快速切换将通过 AbortSignal 自动中断旧请求）')
                .font(12)
                .tone('muted')
            ),
        error: (err) =>
          Column({ align: 'center', gap: 10, pad: 40 })
            .surface('card')
            .children(
              Text(`加载异常：${err.message}`).tone('danger').bold(),
              Button('重试').variant('primary').onPress(() => m.feed.refetch())
            ),
        ready: (products) =>
          products.length === 0
            ? Column({ align: 'center', gap: 12, pad: 52 })
                .surface('card')
                .children(
                  Text('🔍 没有找到符合当前筛选条件的宝贝').font(16).bold(),
                  Text('试试清空搜索词或切换回「全部精选」类目').font(13).tone('muted'),
                  Button('重置全部筛选条件').variant('primary').onPress(m.clearFilters)
                )
            : Grid({ cols: 4, gap: 16 }).children(
                List(
                  () => products,
                  (p) => p.id,
                  (item) => ProductCard(item, m)
                )
              ),
      })
    )
);

function ProductCard(item: () => Product, m: typeof TaobaoMallModel) {
  return Column({ justify: 'between', gap: 10 })
    .surface('card')
    .overflowHidden()
    .hover({ translateY: -3, borderColor: '#ff5000' })
    .children(
      // Clickable Upper Area -> Opens SKU Quick-View Modal
      Column({ gap: 8 })
        .pointer()
        .onPress(() => m.openDetail(item().id))
        .children(
          Image(() => item().coverSvg)
            .width('100%')
            .height(190)
            .alt('商品封面'),

          Column({ gap: 6 })
            .padX(14)
            .children(
              // Marketing Tags Row
              Row({ gap: 5, wrap: true }).children(
                Match(() => item().isTmall, {
                  then: () =>
                    Badge('天猫')
                      .bg('#ff0036')
                      .color('#ffffff')
                      .border('none')
                      .font(11),
                }),
                Match(() => item().isSubsidy, {
                  then: () =>
                    Badge('百亿补贴')
                      .bg('#fff1f2')
                      .color('#e11d48')
                      .border('1px solid #fecdd3')
                      .font(11),
                }),
                Match(() => item().freeShip, {
                  then: () =>
                    Badge('包邮')
                      .bg('#ecfdf5')
                      .color('#059669')
                      .border('none')
                      .font(11),
                })
              ),

              // 2-Line Clamped Product Title
              Text(() => item().title)
                .font(14)
                .bold()
                .clamp(2)
                .height(42),

              // Price + Sales Volume Row
              Row({ justify: 'between', align: 'end' }).children(
                Row({ gap: 4, align: 'end' }).children(
                  Text('¥').font(13).bold().color('#ff5000'),
                  Text(() => item().price)
                    .font(22)
                    .bold()
                    .mono()
                    .tabular()
                    .color('#ff5000'),
                  Text(() => `¥${item().originPrice}`)
                    .font(11)
                    .tone('muted')
                ),
                Text(() => item().salesText).font(12).tone('muted')
              )
            )
        ),

      // Footer Shop & Action Row
      Box()
        .padX(14)
        .padY(10)
        .border('1px solid var(--k-border)')
        .bg('var(--k-panel)')
        .children(
          Row({ justify: 'between', align: 'center', gap: 6 }).children(
            Column({ gap: 1 }).children(
              Text(() => item().shop).font(11).tone('muted').clamp(1),
              Text(() => `${item().city} · 跨店满300减40`).font(10).color('#ff5000')
            ),
            Row({ gap: 6, align: 'center' }).shrink(0).children(
              Button(() => (m.favorites.includes(item().id) ? '♥' : '♡'))
                .padX(8)
                .padY(5)
                .color(() => (m.favorites.includes(item().id) ? '#ff0036' : 'var(--k-muted)'))
                .onPress(() => m.toggleFavorite(item().id)),
              Button('选规格')
                .padX(10)
                .padY(5)
                .font(12)
                .variant('primary')
                .onPress(() => m.openDetail(item().id))
            )
          )
        )
    );
}
