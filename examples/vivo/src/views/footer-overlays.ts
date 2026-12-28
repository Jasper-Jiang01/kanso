import {
  Badge,
  Box,
  Button,
  Column,
  For,
  Image,
  Row,
  Spacer,
  Svg,
  Text,
  Textarea,
  When,
} from '@kanso/core';
import {
  COPYRIGHT_LINKS,
  FOOTER_COLUMNS,
  SOCIAL_LINKS,
  VIVO_SVGS,
} from '../data/vivo-data.js';
import type { VivoStoreType } from '../models/vivo-store.js';

export function VivoFooter(m: VivoStoreType) {
  return Box()
    .as('footer')
    .fullWidth()
    .bg('#242933')
    .color('#ffffff')
    .css({ paddingTop: 76 })
    .children(
      Column()
        .maxWidth(1280)
        .fullWidth()
        .center()
        .children(
          // 顶部 5 列导航 + 右侧服务热线与官方社媒
          Row()
            .fullWidth()
            .align('start')
            .between()
            .css({ paddingBottom: 68 })
            .children(
              Row(
                { gap: 0, align: 'start' },
                ...FOOTER_COLUMNS.map((col) =>
                  Column()
                    .width(150)
                    .align('start')
                    .children(
                      Text(col.title)
                        .font(16)
                        .color('#ffffff')
                        .css({ fontWeight: 500, marginBottom: 34 }),
                      Column(
                        { gap: 18, align: 'start' },
                        ...col.links.map((link) =>
                          Button(link)
                            .unstyled()
                            .font(14)
                            .color('#8a8f99')
                            .hover({ color: '#ffffff' })
                            .transition('color .2s ease')
                            .css({
                              textAlign: 'left',
                              lineHeight: 1.35,
                              justifyContent: 'flex-start',
                            })
                            .click(() => m.showToast(`已打开「${link}」`))
                        )
                      )
                    )
                )
              ),

              // 右侧客服热线区
              Column({ gap: 24, align: 'start' })
                .width(410)
                .children(
                  Button()
                    .unstyled()
                    .gap(10)
                    .font(16)
                    .color('#8a8f99')
                    .hover({ color: '#ffffff' })
                    .transition('color .2s ease')
                    .css({ fontWeight: 500 })
                    .click(() => m.showToast('正在连接 vivo 7×24 在线人工客服...'))
                    .children(Svg(VIVO_SVGS.chatBubble), Text('在线客服')),

                  Column({ gap: 6, align: 'start' }).children(
                    Row({ gap: 10 })
                      .middle()
                      .color('#8a8f99')
                      .children(
                        Svg(VIVO_SVGS.phoneCall),
                        Text('7*24小时服务热线')
                          .font(16)
                          .color('#8a8f99')
                          .css({ fontWeight: 500 })
                      ),
                    Text('95033')
                      .font(28)
                      .color('#ffffff')
                      .tabular()
                      .css({ fontWeight: 600, marginLeft: 30, lineHeight: 1.15 })
                  ),

                  Column({ gap: 6, align: 'start' }).children(
                    Row({ gap: 10, align: 'start' })
                      .color('#8a8f99')
                      .children(
                        Box().css({ marginTop: 2 }).children(Svg(VIVO_SVGS.vipSupport)),
                        Column({ gap: 2 }).children(
                          Text('7*24小时尊享服务热线')
                            .font(16)
                            .color('#8a8f99')
                            .css({ fontWeight: 500 }),
                          Text('(适用于X Fold、X Flip、X/iQOO Ultra、X Pro Max系列)')
                            .font(13)
                            .color('#8a8f99')
                            .css({ lineHeight: 1.45 })
                        )
                      ),
                    Text('400-679-9688')
                      .font(28)
                      .color('#ffffff')
                      .tabular()
                      .css({ fontWeight: 600, marginLeft: 30, lineHeight: 1.15 })
                  ),

                  Column({ gap: 6, align: 'start' }).children(
                    Row({ gap: 10 })
                      .middle()
                      .color('#8a8f99')
                      .children(
                        Svg(VIVO_SVGS.mailBox),
                        Text('服务监督邮箱')
                          .font(16)
                          .color('#8a8f99')
                          .css({ fontWeight: 500 })
                      ),
                    Text('vivo@vivo.com.cn')
                      .font(14)
                      .color('#8a8f99')
                      .css({ marginLeft: 30 })
                  ),

                  Column({ gap: 14, align: 'start' })
                    .css({ marginTop: 4 })
                    .children(
                      Row({ gap: 10 })
                        .middle()
                        .color('#8a8f99')
                        .children(
                          Svg(VIVO_SVGS.followPlus),
                          Text('关注vivo')
                            .font(16)
                            .color('#8a8f99')
                            .css({ fontWeight: 500 })
                        ),
                      Row(
                        { gap: 14 },
                        ...SOCIAL_LINKS.map((soc) =>
                          Box()
                            .css({ position: 'relative' })
                            .enter(() => m.setHoveredSocial(soc.id))
                            .leave(() => m.setHoveredSocial(null))
                            .children(
                              Button()
                                .unstyled()
                                .width(40)
                                .height(34)
                                .aria('label', soc.name)
                                .click(() => m.showToast(`关注 vivo ${soc.name}`))
                                .children(
                                  Image(() =>
                                    m.hoveredSocialId === soc.id
                                      ? soc.hoverIconUrl
                                      : soc.iconUrl
                                  )
                                    .width(40)
                                    .height(34)
                                    .alt(soc.name)
                                    .css({ objectFit: 'contain' })
                                ),
                              When(
                                () => Boolean(soc.qrUrl) && m.hoveredSocialId === soc.id,
                                () =>
                                  Column({ gap: 8, align: 'center' })
                                    .bg('#ffffff')
                                    .pad(14)
                                    .radius(14)
                                    .shadow('0 14px 36px rgba(0,0,0,0.28)')
                                    .css({
                                      position: 'absolute',
                                      bottom: 46,
                                      left: '50%',
                                      transform: 'translateX(-50%)',
                                      width: 164,
                                      zIndex: 80,
                                    })
                                    .children(
                                      Image(soc.qrUrl!)
                                        .size(132)
                                        .radius(6)
                                        .alt(soc.name),
                                      Text(soc.qrHint ?? soc.name)
                                        .font(12)
                                        .color('#575c66')
                                    )
                              )
                            )
                        )
                      ).css({ marginLeft: 30 })
                    )
                )
            ),

          // 底部备案与版权栏
          Row()
            .fullWidth()
            .between()
            .padY(28)
            .css({ borderTop: '1px solid rgba(255,255,255,0.08)' })
            .children(
              Row({ gap: 8 })
                .middle()
                .wrap()
                .children(
                  Text('©2014-2026 广东天宸网络科技有限公司 版权所有')
                    .font(12)
                    .color('#8a8f99'),
                  ...COPYRIGHT_LINKS.flatMap((item) => [
                    Text('|').font(12).color('rgba(138,143,153,0.45)'),
                    Button(item)
                      .unstyled()
                      .font(12)
                      .color('#8a8f99')
                      .hover({ color: '#ffffff' })
                      .transition('color .2s ease')
                      .click(() => m.showToast(`查看 vivo ${item}`)),
                  ])
                ),
              Button()
                .unstyled()
                .gap(8)
                .font(12)
                .color('#8a8f99')
                .hover({ color: '#ffffff' })
                .transition('color .2s ease')
                .click(() => m.showToast('当前站点：中国大陆 (简体中文)'))
                .children(Text('Select Location'), Svg(VIVO_SVGS.globe))
            )
        )
    );
}

export function FloatingToolsAndModals(m: VivoStoreType) {
  return Box().children(
    // 顶部搜索展开时的半透明背景遮罩
    When(
      () => m.searchOpen,
      () =>
        Box()
          .bg('rgba(0,0,0,0.22)')
          .click(() => {
            m.closeSearch();
          })
          .css({
            position: 'fixed',
            inset: '0',
            zIndex: 50,
          })
    ),

    // 右下角悬浮意见反馈 + 返回顶部圆钮
    Column({ gap: 14 })
      .css({
        position: 'fixed',
        right: 30,
        bottom: 38,
        zIndex: 58,
      })
      .children(
        Button()
          .unstyled()
          .size(48)
          .pill()
          .bg('#ffffff')
          .shadow('0 6px 22px rgba(36,41,51,0.12)')
          .hover({ shadow: '0 10px 28px rgba(36,41,51,0.18)', translateY: -2 })
          .transition('all .2s ease')
          .aria('label', '意见反馈')
          .click(() => m.openFeedback())
          .children(Svg(VIVO_SVGS.feedbackEdit)),
        When(
          () => m.showBackTop,
          () =>
            Button()
              .unstyled()
              .size(48)
              .pill()
              .bg('#ffffff')
              .shadow('0 6px 22px rgba(36,41,51,0.12)')
              .hover({ shadow: '0 10px 28px rgba(36,41,51,0.18)', translateY: -2 })
              .transition('all .2s ease')
              .aria('label', '回到顶部')
              .click(() => window.scrollTo({ top: 0, behavior: 'smooth' }))
              .children(Svg(VIVO_SVGS.backTop))
        )
      ),

    // 产品快速预览与立即选购弹窗
    When(
      () => m.selectedProduct !== null,
      () =>
        Box()
          .bg('rgba(24,28,36,0.52)')
          .click(() => m.closeProduct())
          .css({
            position: 'fixed',
            inset: '0',
            zIndex: 100,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            backdropFilter: 'blur(6px)',
          })
          .children(
            Column({ gap: 22 })
              .width(540)
              .bg('#ffffff')
              .pad(32)
              .radius(28)
              .shadow('0 28px 64px rgba(0,0,0,0.22)')
              .click((e) => e.stopPropagation())
              .children(
                Row()
                  .between()
                  .children(
                    Row({ gap: 10 })
                      .middle()
                      .children(
                        Text(() => m.selectedProduct?.name ?? '')
                          .font(22)
                          .color('#242933')
                          .css({ fontWeight: 600 }),
                        When(
                          () => Boolean(m.selectedProduct?.isNew),
                          () =>
                            Badge('NEW')
                              .bg('#eef2ff')
                              .color('#415fff')
                              .border('none')
                        )
                      ),
                    Button()
                      .unstyled()
                      .size(32)
                      .pill()
                      .bg('#f5f7fa')
                      .color('#575c66')
                      .hover({ bg: '#e8ecf2', color: '#242933' })
                      .click(() => m.closeProduct())
                      .children(Svg(VIVO_SVGS.close))
                  ),
                Row({ gap: 24 })
                  .pad(24)
                  .radius(20)
                  .bg('#f7f8fa')
                  .middle()
                  .justify('center')
                  .children(
                    Image(() => m.selectedProduct?.backImg ?? '')
                      .height(176)
                      .css({ objectFit: 'contain' }),
                    When(
                      () =>
                        Boolean(m.selectedProduct?.frontImg) &&
                        !m.selectedProduct?.wideSingle,
                      () =>
                        Image(() => m.selectedProduct?.frontImg ?? '')
                          .height(176)
                          .css({ objectFit: 'contain' })
                    )
                  ),
                Column({ gap: 8 }).children(
                  Text(() => m.selectedProduct?.tagline ?? '')
                    .font(15)
                    .color('#575c66'),
                  Row()
                    .between()
                    .css({ marginTop: 6 })
                    .children(
                      Text(() => `¥${m.selectedProduct?.price ?? 0} 起`)
                        .font(26)
                        .color('#242933')
                        .tabular()
                        .css({ fontWeight: 600 }),
                      Row({ gap: 12 }).children(
                        Button('查看详情')
                          .unstyled()
                          .height(42)
                          .padX(22)
                          .pill()
                          .border('1.5px solid #242933')
                          .font(14)
                          .color('#242933')
                          .hover({ bg: '#f5f7fa' })
                          .css({ fontWeight: 500 })
                          .click(() => {
                            const name = m.selectedProduct?.name ?? '';
                            m.closeProduct();
                            m.showToast(`已打开「${name}」技术规格页`);
                          }),
                        Button('加入购物车')
                          .unstyled()
                          .height(42)
                          .padX(24)
                          .pill()
                          .bg('#415fff')
                          .font(14)
                          .color('#ffffff')
                          .hover({ bg: '#324ee8' })
                          .css({ fontWeight: 500 })
                          .click(() => {
                            if (m.selectedProduct) m.addToCart(m.selectedProduct);
                          })
                      )
                    )
                )
              )
          )
    ),

    // 探索vivo 专题故事弹窗
    When(
      () => m.selectedExplore !== null,
      () =>
        Box()
          .bg('rgba(24,28,36,0.55)')
          .click(() => m.closeExplore())
          .css({
            position: 'fixed',
            inset: '0',
            zIndex: 100,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            backdropFilter: 'blur(6px)',
          })
          .children(
            Column({ gap: 18 })
              .width(520)
              .bg('#ffffff')
              .radius(28)
              .clip()
              .shadow('0 28px 64px rgba(0,0,0,0.25)')
              .click((e) => e.stopPropagation())
              .children(
                Image(() => m.selectedExplore?.imgUrl ?? '')
                  .fullWidth()
                  .height(240)
                  .css({ objectFit: 'cover' }),
                Column({ gap: 12 })
                  .pad('8px 32px 30px')
                  .children(
                    Text(() => `探索 vivo · ${m.selectedExplore?.title ?? ''}`)
                      .font(22)
                      .color('#242933')
                      .css({ fontWeight: 600 }),
                    Text(() => m.selectedExplore?.subtitle ?? '')
                      .font(16)
                      .color('#415fff')
                      .css({ fontWeight: 500 }),
                    Text(() => m.selectedExplore?.detail ?? '')
                      .font(14)
                      .color('#575c66')
                      .css({ lineHeight: 1.7 }),
                    Row()
                      .justify('end')
                      .css({ marginTop: 8 })
                      .children(
                        Button('我知道了')
                          .unstyled()
                          .height(40)
                          .padX(24)
                          .pill()
                          .bg('#242933')
                          .color('#ffffff')
                          .font(14)
                          .click(() => m.closeExplore())
                      )
                  )
              )
          )
    ),

    // 购物车抽屉弹窗
    When(
      () => m.cartOpen,
      () =>
        Box()
          .bg('rgba(24,28,36,0.48)')
          .click(() => m.toggleCart(false))
          .css({
            position: 'fixed',
            inset: '0',
            zIndex: 100,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          })
          .children(
            Column({ gap: 18 })
              .width(460)
              .bg('#ffffff')
              .pad(28)
              .radius(24)
              .shadow('0 24px 56px rgba(0,0,0,0.2)')
              .click((e) => e.stopPropagation())
              .children(
                Row()
                  .between()
                  .children(
                    Text(() => `vivo 官方购物车 (${m.cartCount})`)
                      .font(18)
                      .color('#242933')
                      .css({ fontWeight: 600 }),
                    Button()
                      .unstyled()
                      .size(30)
                      .pill()
                      .bg('#f5f7fa')
                      .color('#575c66')
                      .click(() => m.toggleCart(false))
                      .children(Svg(VIVO_SVGS.close))
                  ),
                When(
                  () => m.cart.length > 0,
                  () =>
                    Column({ gap: 12 }).children(
                      For(
                        () => m.cart,
                        (entry) =>
                          Row({ gap: 12 })
                            .pad(12)
                            .radius(14)
                            .bg('#f7f8fa')
                            .middle()
                            .children(
                              Image(() => entry.img)
                                .size(48)
                                .css({ objectFit: 'contain' }),
                              Column({ gap: 2 }).children(
                                Text(() => entry.name)
                                  .font(14)
                                  .color('#242933')
                                  .css({ fontWeight: 500 }),
                                Text(() => `¥${entry.price} × ${entry.qty}`)
                                  .font(13)
                                  .color('#8a8f99')
                              ),
                              Spacer(),
                              Button('移除')
                                .unstyled()
                                .font(12)
                                .color('#8a8f99')
                                .hover({ color: '#e53935' })
                                .click(() => m.removeFromCart(entry.id))
                            )
                      ),
                      Row()
                        .between()
                        .css({ marginTop: 8 })
                        .children(
                          Text(() => `合计：¥${m.cartTotal}`)
                            .font(18)
                            .color('#242933')
                            .tabular()
                            .css({ fontWeight: 600 }),
                          Button('去结算')
                            .unstyled()
                            .height(40)
                            .padX(24)
                            .pill()
                            .bg('#415fff')
                            .color('#ffffff')
                            .font(14)
                            .click(() => {
                              m.toggleCart(false);
                              m.showToast('已跳转 vivo 官方商城收银台');
                            })
                        )
                    ),
                  () =>
                    Column({ gap: 12, align: 'center' })
                      .padY(28)
                      .children(
                        Text('购物车还是空的，去挑选心仪的新品吧')
                          .font(14)
                          .color('#8a8f99'),
                        Button('选购 S70系列')
                          .unstyled()
                          .height(38)
                          .padX(22)
                          .pill()
                          .bg('#242933')
                          .color('#ffffff')
                          .font(13)
                          .click(() => {
                            m.toggleCart(false);
                            m.openProductById('s70-pro');
                          })
                      )
                )
              )
          )
    ),

    // 意见反馈弹窗
    When(
      () => m.feedbackOpen,
      () =>
        Box()
          .bg('rgba(24,28,36,0.48)')
          .click(() => m.closeFeedback())
          .css({
            position: 'fixed',
            inset: '0',
            zIndex: 100,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          })
          .children(
            Column({ gap: 16 })
              .width(440)
              .bg('#ffffff')
              .pad(28)
              .radius(24)
              .shadow('0 24px 56px rgba(0,0,0,0.2)')
              .click((e) => e.stopPropagation())
              .children(
                Row()
                  .between()
                  .children(
                    Text('vivo 官网体验反馈')
                      .font(18)
                      .color('#242933')
                      .css({ fontWeight: 600 }),
                    Button()
                      .unstyled()
                      .size(30)
                      .pill()
                      .bg('#f5f7fa')
                      .color('#575c66')
                      .click(() => m.closeFeedback())
                      .children(Svg(VIVO_SVGS.close))
                  ),
                Row({ gap: 12 }).children(
                  Button('体验很棒 👍')
                    .unstyled()
                    .grow()
                    .height(40)
                    .radius(12)
                    .font(14)
                    .bg(() => (m.feedbackScore === 'up' ? '#eef2ff' : '#f5f7fa'))
                    .color(() => (m.feedbackScore === 'up' ? '#415fff' : '#242933'))
                    .click(() => m.setFeedbackScore('up')),
                  Button('有待改进 💡')
                    .unstyled()
                    .grow()
                    .height(40)
                    .radius(12)
                    .font(14)
                    .bg(() => (m.feedbackScore === 'down' ? '#eef2ff' : '#f5f7fa'))
                    .color(() => (m.feedbackScore === 'down' ? '#415fff' : '#242933'))
                    .click(() => m.setFeedbackScore('down'))
                ),
                Textarea()
                  .placeholder('请输入您对 vivo 官网页面设计或产品体验的建议...')
                  .rows(3)
                  .value(() => m.feedbackText)
                  .onInput((v) => m.setFeedbackText(v))
                  .bg('#f7f8fa')
                  .border('1px solid #e3e6ed')
                  .radius(12),
                Row()
                  .justify('end')
                  .children(
                    Button('提交反馈')
                      .unstyled()
                      .height(40)
                      .padX(24)
                      .pill()
                      .bg('#415fff')
                      .color('#ffffff')
                      .font(14)
                      .click(() => m.submitFeedback())
                  )
              )
          )
    ),

    // 轻量悬浮通知胶囊
    When(
      () => m.toastMessage !== '',
      () =>
        Box()
          .bg('#242933')
          .color('#ffffff')
          .padX(22)
          .padY(12)
          .pill()
          .shadow('0 12px 32px rgba(36,41,51,0.28)')
          .css({
            position: 'fixed',
            bottom: 40,
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 120,
          })
          .children(Text(() => m.toastMessage).font(14).color('#ffffff'))
    )
  );
}
