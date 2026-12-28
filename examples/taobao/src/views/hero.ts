import {
  Badge,
  Box,
  Button,
  Column,
  Divider,
  Grid,
  Image,
  Row,
  Text,
  view,
} from '@kanso/core';
import { CATEGORIES, PROMO_BANNERS } from '../data/catalog';
import { TaobaoMallModel } from '../models/mall';

export const HeroSection = view(TaobaoMallModel, (m) =>
  Row({ gap: 16, align: 'stretch' })
    .maxWidth(1220)
    .center()
    .padX(20)
    .padY(16)
    .children(
      // 1. Left Category Rail (215px fixed width)
      Column({ gap: 4, pad: 12 })
        .width(215)
        .shrink(0)
        .surface('card')
        .children(
          Row(
            { justify: 'between', align: 'center' },
            Text('主题市场').bold().font(15),
            Badge('10 大类目').font(11)
          )
            .padX(8)
            .padY(4),
          ...CATEGORIES.map((cat) =>
            Row(
              { justify: 'between', align: 'center', gap: 8 },
              Row(
                { gap: 8, align: 'center' },
                Text(cat.icon).font(15),
                Text(cat.name)
                  .font(13)
                  .bold()
                  .color(m.activeCategory === cat.id ? '#ff5000' : 'var(--k-text)')
              ),
              Text(cat.sub).font(11).tone('muted')
            )
              .padX(10)
              .padY(7)
              .radius(8)
              .pointer()
              .bg(m.activeCategory === cat.id ? '#fff1e6' : 'transparent')
              .hover({ bg: '#fff7f0' })
              .onPress(() => m.selectCategory(cat.id))
          )
        ),

      // 2. Center Main Stage: Campaign Carousel + 百亿补贴 Flash Sale 4-Grid
      Column({ gap: 14 })
        .grow()
        .children(
          // Main Promotional Banner
          Column({ justify: 'between', gap: 14, pad: 24 })
            .height(210)
            .radius(16)
            .bg(m.currentBanner.bg)
            .color('#ffffff')
            .shadow('0 10px 26px rgba(255, 80, 0, 0.16)')
            .children(
              Row(
                { justify: 'between', align: 'center' },
                Badge(m.currentBanner.tag)
                  .bg('rgba(255,255,255,0.2)')
                  .color('#ffffff')
                  .border('1px solid rgba(255,255,255,0.35)'),
                Row(
                  { gap: 6 },
                  Button('‹')
                    .padX(10)
                    .padY(3)
                    .round('full')
                    .bg('rgba(0,0,0,0.25)')
                    .color('#ffffff')
                    .border('none')
                    .onPress(m.prevBanner),
                  Button('›')
                    .padX(10)
                    .padY(3)
                    .round('full')
                    .bg('rgba(0,0,0,0.25)')
                    .color('#ffffff')
                    .border('none')
                    .onPress(m.nextBanner)
                )
              ),

              Column(
                { gap: 6 },
                Text(m.currentBanner.title).font(26).bold().color('#ffffff'),
                Text(m.currentBanner.subtitle).font(13).color('rgba(255,255,255,0.88)')
              ),

              Row(
                { justify: 'between', align: 'center' },
                Button(m.currentBanner.cta)
                  .round('full')
                  .bg('#ffffff')
                  .color('#ff5000')
                  .border('none')
                  .bold()
                  .onPress(() => m.selectCategory(m.currentBanner.filterCat)),

                Row(
                  { gap: 6 },
                  ...PROMO_BANNERS.map((_b, idx) =>
                    Box()
                      .width(22)
                      .height(6)
                      .round('full')
                      .pointer()
                      .bg(m.bannerIdx === idx ? '#ffffff' : 'rgba(255,255,255,0.38)')
                      .onPress(() => m.setBanner(idx))
                  )
                )
              )
            ),

          // 百亿补贴 · Flash Sale Section
          Column({ gap: 12, pad: 16 })
            .surface('card')
            .children(
              Row(
                { justify: 'between', align: 'center', wrap: true, gap: 8 },
                Row(
                  { gap: 10, align: 'center' },
                  Text('⚡ 百亿补贴 · 限时狂秒').font(16).bold().color('#ff0036'),
                  Badge('官方补贴 · 假一赔十').bg('#ffe4e6').color('#e11d48').border('none')
                ),
                // Fine-grained O(1) countdown slots: ticking updates ONLY these 3 text nodes!
                Row(
                  { gap: 4, align: 'center' },
                  Text('距本场结束').font(12).tone('muted'),
                  Badge(m.countdownParts.hh).mono().bg('#111827').color('#ffffff'),
                  Text(':').bold(),
                  Badge(m.countdownParts.mm).mono().bg('#111827').color('#ffffff'),
                  Text(':').bold(),
                  Badge(m.countdownParts.ss).mono().bg('#ff0036').color('#ffffff')
                )
              ),

              Grid(
                { cols: 4, gap: 10 },
                ...m.flashSaleProducts.map((item) =>
                  Column(
                    { gap: 6, pad: 8 },
                    Image(item.coverSvg).width('100%').height(86).radius(8).alt(item.title),
                    Text(item.title).font(12).clamp(1).bold(),
                    Row(
                      { align: 'end', justify: 'between' },
                      Text(`¥${item.price}`).font(15).bold().mono().color('#ff0036'),
                      Text(`¥${item.originPrice}`)
                        .font(11)
                        .tone('muted')
                        .css({ textDecoration: 'line-through' })
                    )
                  )
                    .surface('panel')
                    .radius(10)
                    .pointer()
                    .hover({ translateY: -2, borderColor: '#ff5000' })
                    .onPress(() => m.openDetail(item.id))
                )
              )
            )
        ),

      // 3. Right User VIP & Order Center Rail (265px fixed width)
      Column({ gap: 12, pad: 16 })
        .width(265)
        .shrink(0)
        .surface('card')
        .children(
          // User Avatar & Greeting
          Row(
            { gap: 12, align: 'center' },
            Box(Text('淘').font(18).bold().center())
              .size(46)
              .round('full')
              .bg('linear-gradient(135deg, #ff9000, #ff5000)')
              .color('#ffffff')
              .pad(10),
            Column(
              { gap: 2 },
              Text('Hi! 简素体验官').bold().font(14),
              Badge('88VIP 淘气值 1280').bg('#fef3c7').color('#b45309').font(11)
            )
          ),

          // Live Order Status Counters (Pending Ship increments on checkout!)
          Grid(
            { cols: 4, gap: 6 },
            Column(
              { align: 'center', gap: 2 },
              Text(m.pendingPayCount).font(16).bold().mono().tabular(),
              Text('待付款').font(11).tone('muted')
            ),
            Column(
              { align: 'center', gap: 2 },
              Text(m.pendingShipCount).font(16).bold().mono().tabular().color('#ff5000'),
              Text('待发货').font(11).tone('muted')
            ),
            Column(
              { align: 'center', gap: 2 },
              Text(m.pendingRecvCount).font(16).bold().mono().tabular(),
              Text('待收货').font(11).tone('muted')
            ),
            Column(
              { align: 'center', gap: 2 },
              Text(m.pendingRateCount).font(16).bold().mono().tabular(),
              Text('待评价').font(11).tone('muted')
            )
          )
            .surface('panel')
            .pad(10)
            .radius(10),

          // 88VIP Red Packet Coupon Card
          Column(
            { gap: 8, pad: 12 },
            Row(
              { justify: 'between', align: 'center' },
              Text('🧧 88VIP 专享无门槛红包').font(12).bold().color('#be123c'),
              Text('¥25').font(20).bold().mono().color('#e11d48')
            ),
            Button(m.vipCouponClaimed ? '✓ 已领取（结算满¥50直减）' : '立即免费领取')
              .id('claim-vip-coupon-btn')
              .round('full')
              .bg('#e11d48')
              .color('#ffffff')
              .border('none')
              .disabled(m.vipCouponClaimed)
              .onPress(m.claimVipCoupon)
          )
            .radius(12)
            .bg('linear-gradient(135deg, #fff1f2 0%, #ffe4e6 100%)')
            .border('1px solid #fecdd3'),

          Divider(),

          // Taobao Headlines & Quick Cart Entry
          Column(
            { gap: 6 },
            Text('📢 淘宝头条 · 架构快讯').font(12).bold(),
            Text('• 纯 TS 空间原语编译为原生 <template>，无虚拟 DOM 开销').font(12).tone('muted'),
            Text('• 试试快速连续点击左侧类目，观察 AbortSignal 自动取消旧请求').font(12).tone('muted')
          ),

          Button(`打开购物车去结算 (${m.cartTotalQty} 件)`)
            .variant('primary')
            .grow()
            .onPress(m.openCart)
        )
    )
);
