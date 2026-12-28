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
          Row({ justify: 'between', align: 'center' }).padX(8).padY(4).children(
            Text('主题市场').bold().font(15),
            Badge('10 大类目').font(11)
          ),
          ...CATEGORIES.map((cat) =>
            Row({ justify: 'between', align: 'center', gap: 8 })
              .padX(10)
              .padY(7)
              .radius(8)
              .pointer()
              .bg(() => (m.activeCategory === cat.id ? '#fff1e6' : 'transparent'))
              .hover({ bg: '#fff7f0' })
              .onPress(() => m.selectCategory(cat.id))
              .children(
                Row({ gap: 8, align: 'center' }).children(
                  Text(cat.icon).font(15),
                  Text(cat.name)
                    .font(13)
                    .bold()
                    .color(() => (m.activeCategory === cat.id ? '#ff5000' : 'var(--k-text)'))
                ),
                Text(cat.sub).font(11).tone('muted')
              )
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
            .bg(() => m.currentBanner.bg)
            .color('#ffffff')
            .shadow('0 10px 26px rgba(255, 80, 0, 0.16)')
            .children(
              Row({ justify: 'between', align: 'center' }).children(
                Badge(() => m.currentBanner.tag)
                  .bg('rgba(255,255,255,0.2)')
                  .color('#ffffff')
                  .border('1px solid rgba(255,255,255,0.35)'),
                Row({ gap: 6 }).children(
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

              Column({ gap: 6 }).children(
                Text(() => m.currentBanner.title).font(26).bold().color('#ffffff'),
                Text(() => m.currentBanner.subtitle).font(13).color('rgba(255,255,255,0.88)')
              ),

              Row({ justify: 'between', align: 'center' }).children(
                Button(() => m.currentBanner.cta)
                  .round('full')
                  .bg('#ffffff')
                  .color('#ff5000')
                  .border('none')
                  .bold()
                  .onPress(() => m.selectCategory(m.currentBanner.filterCat)),

                Row({ gap: 6 }).children(
                  ...PROMO_BANNERS.map((_b, idx) =>
                    Box()
                      .width(22)
                      .height(6)
                      .round('full')
                      .pointer()
                      .bg(() =>
                        m.bannerIdx === idx ? '#ffffff' : 'rgba(255,255,255,0.38)'
                      )
                      .onPress(() => m.setBanner(idx))
                  )
                )
              )
            ),

          // 百亿补贴 · Flash Sale Section
          Column({ gap: 12, pad: 16 })
            .surface('card')
            .children(
              Row({ justify: 'between', align: 'center', wrap: true, gap: 8 }).children(
                Row({ gap: 10, align: 'center' }).children(
                  Text('⚡ 百亿补贴 · 限时狂秒').font(16).bold().color('#ff0036'),
                  Badge('官方补贴 · 假一赔十').bg('#ffe4e6').color('#e11d48').border('none')
                ),
                // Fine-grained O(1) countdown slots: ticking updates ONLY these 3 text nodes!
                Row({ gap: 4, align: 'center' }).children(
                  Text('距本场结束').font(12).tone('muted'),
                  Badge(() => m.countdownParts.hh).mono().bg('#111827').color('#ffffff'),
                  Text(':').bold(),
                  Badge(() => m.countdownParts.mm).mono().bg('#111827').color('#ffffff'),
                  Text(':').bold(),
                  Badge(() => m.countdownParts.ss).mono().bg('#ff0036').color('#ffffff')
                )
              ),

              Grid({ cols: 4, gap: 10 }).children(
                ...m.flashSaleProducts.map((item) =>
                  Column({ gap: 6, pad: 8 })
                    .surface('panel')
                    .radius(10)
                    .pointer()
                    .hover({ translateY: -2, borderColor: '#ff5000' })
                    .onPress(() => m.openDetail(item.id))
                    .children(
                      Image(item.coverSvg)
                        .width('100%')
                        .height(86)
                        .radius(8)
                        .alt(item.title),
                      Text(item.title).font(12).clamp(1).bold(),
                      Row({ align: 'end', justify: 'between' }).children(
                        Text(`¥${item.price}`).font(15).bold().mono().color('#ff0036'),
                        Text(`¥${item.originPrice}`).font(11).tone('muted')
                      )
                    )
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
          Row({ gap: 12, align: 'center' }).children(
            Box()
              .size(46)
              .round('full')
              .bg('linear-gradient(135deg, #ff9000, #ff5000)')
              .color('#ffffff')
              .pad(10)
              .children(Text('淘').font(18).bold().center()),
            Column({ gap: 2 }).children(
              Text('Hi! 简素体验官').bold().font(14),
              Badge('88VIP 淘气值 1280').bg('#fef3c7').color('#b45309').font(11)
            )
          ),

          // Live Order Status Counters (Pending Ship increments on checkout!)
          Grid({ cols: 4, gap: 6 })
            .surface('panel')
            .pad(10)
            .radius(10)
            .children(
              OrderStatCell(() => m.pendingPayCount, '待付款'),
              OrderStatCell(() => m.pendingShipCount, '待发货', true),
              OrderStatCell(() => m.pendingRecvCount, '待收货'),
              OrderStatCell(() => m.pendingRateCount, '待评价')
            ),

          // 88VIP Red Packet Coupon Card
          Column({ gap: 8, pad: 12 })
            .radius(12)
            .bg('linear-gradient(135deg, #fff1f2 0%, #ffe4e6 100%)')
            .border('1px solid #fecdd3')
            .children(
              Row({ justify: 'between', align: 'center' }).children(
                Text('🧧 88VIP 专享无门槛红包').font(12).bold().color('#be123c'),
                Text('¥25').font(20).bold().mono().color('#e11d48')
              ),
              Button(() => (m.vipCouponClaimed ? '✓ 已领取（结算满¥50直减）' : '立即免费领取'))
                .id('claim-vip-coupon-btn')
                .round('full')
                .bg('#e11d48')
                .color('#ffffff')
                .border('none')
                .disabled(() => m.vipCouponClaimed)
                .onPress(m.claimVipCoupon)
            ),

          Divider(),

          // Taobao Headlines & Quick Cart Entry
          Column({ gap: 6 }).children(
            Text('📢 淘宝头条 · 架构快讯').font(12).bold(),
            Text('• 纯 TS 空间原语编译为原生 <template>，无虚拟 DOM 开销').font(12).tone('muted'),
            Text('• 试试快速连续点击左侧类目，观察 AbortSignal 自动取消旧请求').font(12).tone('muted')
          ),

          Button(() => `打开购物车去结算 (${m.cartTotalQty} 件)`)
            .variant('primary')
            .grow()
            .onPress(m.openCart)
        )
    )
);

function OrderStatCell(countFn: () => number, label: string, highlight = false) {
  return Column({ align: 'center', gap: 2 }).children(
    Text(countFn)
      .font(16)
      .bold()
      .mono()
      .tabular()
      .color(highlight ? '#ff5000' : 'var(--k-text)'),
    Text(label).font(11).tone('muted')
  );
}
