import {
  Badge,
  Box,
  Button,
  Checkbox,
  Column,
  For,
  Grid,
  Image,
  Label,
  Match,
  Row,
  Text,
  When,
  view,
  type ReactiveItem,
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
  Column(
    { gap: 16 },
    // 1. Filter & Sort Control Bar
    Row(
      { gap: 12, wrap: true },
      Row(
        { gap: 10, wrap: true },
        Text('猜你喜欢').font(20).bold().color('#ff5000'),
        Badge(m.activeCategoryName).bg('#fff1e6').color('#ff5000'),
        When(m.keyword, Badge(`关键词: "${m.keyword}"`).bg('#fee2e2').color('#dc2626'))
      ).middle(),

      Row(
        { gap: 12, wrap: true },
        Row(
          { gap: 4 },
          ...SORT_OPTIONS.map((opt) =>
            Button(opt.label)
              .padX(12)
              .padY(5)
              .bg(m.sortMode === opt.id ? '#ff5000' : 'var(--k-subtle)')
              .color(m.sortMode === opt.id ? '#ffffff' : 'var(--k-text)')
              .border('none')
              .click(() => m.setSortMode(opt.id))
          )
        ),

        Label().children(
          Checkbox().id('filter-tmall-cb').checked(m.onlyTmall).onChange(m.toggleOnlyTmall),
          Text('仅看天猫').font(13)
        ),
        Label().children(
          Checkbox().id('filter-subsidy-cb').checked(m.onlySubsidy).onChange(m.toggleOnlySubsidy),
          Text('百亿补贴').font(13).color('#ff0036').bold()
        )
      ).middle()
    )
      .between()
      .card()
      .padX(18)
      .padY(12),

    // 2. Async Resource Feed with Automatic AbortSignal Race Protection
    Match(m.feed, {
      loading: () =>
        Column(
          { align: 'center', justify: 'center', gap: 10, pad: 48 },
          Badge('正在为您精选好物...').bg('#fff1e6').color('#ff5000'),
          Text('Kanso $resource 异步状态机加载中（快速切换将通过 AbortSignal 自动中断旧请求）')
            .font(12)
            .muted()
        ).card(),
      error: (err) =>
        Column(
          { align: 'center', gap: 10, pad: 40 },
          Text(`加载异常：${err.message}`).danger().bold(),
          Button('重试').primary().click(() => m.feed.refetch())
        ).card(),
      ready: (products) =>
        When(
          products.length > 0,
          Grid({ cols: 4, gap: 16 }, For(products, (item) => ProductCard(item, m))),
          Column(
            { align: 'center', gap: 12, pad: 52 },
            Text('🔍 没有找到符合当前筛选条件的宝贝').font(16).bold(),
            Text('试试清空搜索词或切换回「全部精选」类目').font(13).muted(),
            Button('重置全部筛选条件').primary().click(m.clearFilters)
          ).card()
        ),
    })
  )
    .maxWidth(1220)
    .center()
    .padX(20)
    .padY(8)
);

function ProductCard(item: ReactiveItem<Product>, m: typeof TaobaoMallModel) {
  return Column(
    { justify: 'between', gap: 10 },
    Column(
      { gap: 8 },
      Image(item.coverSvg).width('100%').height(190).alt('商品封面'),

      Column(
        { gap: 6 },
        Row(
          { gap: 5, wrap: true },
          When(item.isTmall, Badge('天猫').bg('#ff0036').color('#ffffff').border('none').font(11)),
          When(
            item.isSubsidy,
            Badge('百亿补贴').bg('#fff1f2').color('#e11d48').border('1px solid #fecdd3').font(11)
          ),
          When(item.freeShip, Badge('包邮').bg('#ecfdf5').color('#059669').border('none').font(11))
        ),

        Text(item.title).font(14).bold().clamp(2).height(42),

        Row(
          { justify: 'between', align: 'end' },
          Row(
            { gap: 4, align: 'end' },
            Text('¥').font(13).bold().color('#ff5000'),
            Text(item.price).font(22).bold().mono().tabular().color('#ff5000'),
            Text(`¥${item.originPrice}`).font(11).muted().strike()
          ),
          Text(item.salesText).font(12).muted()
        )
      ).padX(14)
    )
      .pointer()
      .click(() => m.openDetail(item.id)),

    Box(
      Row(
        { gap: 6 },
        Column(
          { gap: 1 },
          Text(item.shop).font(11).muted().clamp(1),
          Text(`${item.city} · 跨店满300减40`).font(10).color('#ff5000')
        ),
        Row(
          { gap: 6 },
          Button(m.favorites.includes(item.id) ? '♥' : '♡')
            .padX(8)
            .padY(5)
            .color(m.favorites.includes(item.id) ? '#ff0036' : 'var(--k-muted)')
            .click(() => m.toggleFavorite(item.id)),
          Button('选规格')
            .padX(10)
            .padY(5)
            .font(12)
            .primary()
            .click(() => m.openDetail(item.id))
        )
          .middle()
          .shrink(0)
      ).between()
    )
      .padX(14)
      .padY(10)
      .border('1px solid var(--k-border)')
      .bg('var(--k-panel)')
  )
    .card()
    .overflowHidden()
    .hover({ translateY: -3, borderColor: '#ff5000' });
}
