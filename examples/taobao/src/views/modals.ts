import {
  Badge,
  Box,
  Button,
  Checkbox,
  Column,
  Dialog,
  Divider,
  Image,
  Label,
  List,
  Match,
  Portal,
  Row,
  Text,
  view,
} from '@kanso/core';
import { TaobaoMallModel } from '../models/mall';

export const ProductSkuDialog = view(TaobaoMallModel, (m) =>
  Dialog({
    open: () => m.detailProduct !== null,
    onClose: m.closeDetail,
    title: '选择宝贝规格',
    content: () => {
      const p = m.detailProduct;
      if (!p) return Text('');
      return Column({ gap: 14 }).children(
        Row({ justify: 'between', align: 'start', gap: 12 }).children(
          Image(p.coverSvg).width(120).height(92).radius(10).shrink(0),
          Column({ gap: 4 }).grow().children(
            Row({ gap: 6, align: 'center' }).children(
              p.isTmall ? Badge('天猫旗舰').bg('#ff0036').color('#ffffff') : Badge('淘宝好店'),
              Text(p.shop).font(12).tone('muted')
            ),
            Text(p.title).font(14).bold().clamp(2),
            Row({ gap: 6, align: 'end' }).children(
              Text(() => `¥${m.detailUnitPrice}`).font(24).bold().mono().color('#ff5000'),
              Badge('每满300减40').bg('#fff1e6').color('#ff5000').font(11)
            )
          ),
          Button('✕').variant('ghost').onPress(m.closeDetail)
        ),

        Text(p.subtitle).font(12).tone('muted'),
        Divider(),

        // SKU Options Picker
        Column({ gap: 8 }).children(
          Text('选择款式 / 规格：').font(13).bold(),
          Column({ gap: 6 }).children(
            ...p.skus.map((sku, idx) =>
              Row({ justify: 'between', align: 'center' })
                .padX(12)
                .padY(8)
                .radius(8)
                .pointer()
                .border('1px solid var(--k-border)')
                .bg(() => (m.selectedSkuIdx === idx ? '#fff1e6' : 'var(--k-panel)'))
                .color(() => (m.selectedSkuIdx === idx ? '#ff5000' : 'var(--k-text)'))
                .onPress(() => m.selectSku(idx))
                .children(
                  Text(sku.label).font(13).bold(),
                  Text(sku.deltaPrice > 0 ? `+¥${sku.deltaPrice}` : '标准价')
                    .font(12)
                    .mono()
                )
            )
          )
        ),

        // Quantity Stepper
        Row({ justify: 'between', align: 'center' }).children(
          Text('购买数量：').font(13).bold(),
          Row({ gap: 8, align: 'center' }).children(
            Button('−').padX(10).padY(4).onPress(() => m.changeDetailQty(-1)),
            Text(() => m.detailQty).font(15).bold().mono().tabular().padX(8),
            Button('+').padX(10).padY(4).onPress(() => m.changeDetailQty(1))
          )
        ),

        Divider(),

        Row({ gap: 10 }).children(
          Button('加入购物车')
            .id('confirm-add-cart-btn')
            .grow()
            .round('full')
            .padY(10)
            .border('none')
            .bg('linear-gradient(90deg, #ffd000 0%, #ff9000 100%)')
            .color('#111827')
            .bold()
            .onPress(() => m.quickAddToCart(p, m.selectedSkuIdx, m.detailQty)),
          Button('立即加购结算')
            .grow()
            .round('full')
            .padY(10)
            .border('none')
            .bg('linear-gradient(90deg, #ff5000 0%, #ff0036 100%)')
            .color('#ffffff')
            .bold()
            .onPress(() => {
              m.quickAddToCart(p, m.selectedSkuIdx, m.detailQty);
              m.openCart();
            })
        )
      );
    },
  })
);

export const ShoppingCartDialog = view(TaobaoMallModel, (m) =>
  Dialog({
    open: () => m.cartOpen,
    onClose: m.closeCart,
    title: '淘宝购物车结算台',
    content: () =>
      Column({ gap: 12 }).children(
        Row({ justify: 'between', align: 'center' }).children(
          Row({ gap: 8, align: 'center' }).children(
            Text('🛒 我的购物车').font(17).bold(),
            Badge(() => `共 ${m.cartTotalQty} 件`).bg('#fff1e6').color('#ff5000')
          ),
          Button('✕').variant('ghost').onPress(m.closeCart)
        ),

        // Live Cross-Store Tiered Discount Progress Banner
        Box()
          .padX(12)
          .padY(8)
          .radius(8)
          .bg('#fff1f2')
          .border('1px solid #fecdd3')
          .children(
            Text(() =>
              m.crossStoreDiscount > 0
                ? `🎉 已享跨店满减 -¥${m.crossStoreDiscount}（再凑 ¥${m.nextTierGap} 可再减 ¥40）`
                : `🔥 跨店每满 ¥300 立减 ¥40，还差 ¥${m.nextTierGap} 即可立减！`
            )
              .font(12)
              .bold()
              .color('#e11d48')
          ),

        // Cart Items List
        Match(() => m.cartItems.length > 0, {
          else: () =>
            Column({ align: 'center', gap: 10, pad: 32 }).children(
              Text('购物车还是空的，去逛逛心仪宝贝吧～').tone('muted').font(13),
              Button('继续逛淘宝').variant('primary').onPress(m.closeCart)
            ),
          then: () =>
            Column({ gap: 10 }).children(
              Row({ justify: 'between', align: 'center' }).children(
                Label().children(
                  Checkbox()
                    .checked(() => m.allCartChecked)
                    .onChange(() => m.toggleAllCart()),
                  Text('全选宝贝').font(13).bold()
                ),
                Text(() => `已选 ${m.checkedCartItems.length} 款`).font(12).tone('muted')
              ),

              Column({ gap: 8 })
                .maxHeight(250)
                .scrollY()
                .children(
                  List(
                    () => m.cartItems,
                    (item) => item.key,
                    (item) =>
                      Row({ gap: 10, align: 'center' })
                        .surface('panel')
                        .pad(10)
                        .radius(10)
                        .children(
                          Checkbox()
                            .checked(() => item().checked)
                            .onChange(() => m.toggleCartItem(item().key)),
                          Image(() => item().coverSvg)
                            .width(56)
                            .height(44)
                            .radius(6)
                            .shrink(0),
                          Column({ gap: 2 }).grow().children(
                            Text(() => item().title).font(12).bold().clamp(1),
                            Badge(() => item().skuLabel).font(10),
                            Text(() => `¥${item().unitPrice}`)
                              .font(14)
                              .bold()
                              .mono()
                              .color('#ff5000')
                          ),
                          Row({ gap: 4, align: 'center' }).shrink(0).children(
                            Button('−')
                              .padX(8)
                              .padY(2)
                              .onPress(() => m.updateCartQty(item().key, -1)),
                            Text(() => item().qty).font(13).bold().mono().padX(4),
                            Button('+')
                              .padX(8)
                              .padY(2)
                              .onPress(() => m.updateCartQty(item().key, 1)),
                            Button('删')
                              .variant('ghost')
                              .color('#ef4444')
                              .padX(6)
                              .onPress(() => m.removeCartItem(item().key))
                          )
                        )
                  )
                ),

              Divider(),

              // Pricing Engine Summary
              Column({ gap: 4 })
                .surface('panel')
                .pad(12)
                .radius(10)
                .children(
                  Row({ justify: 'between' }).children(
                    Text('商品总额').font(12).tone('muted'),
                    Text(() => `¥${m.rawSubtotal}`).font(12).mono()
                  ),
                  Row({ justify: 'between' }).children(
                    Text('跨店每满300减40').font(12).tone('muted'),
                    Text(() => `-¥${m.crossStoreDiscount}`).font(12).mono().color('#ff0036')
                  ),
                  Row({ justify: 'between' }).children(
                    Text('88VIP 专享无门槛红包').font(12).tone('muted'),
                    Text(() =>
                      m.couponDiscount > 0
                        ? `-¥${m.couponDiscount}`
                        : m.vipCouponClaimed
                          ? '满¥50可用'
                          : '首页右侧可免费领¥25'
                    )
                      .font(12)
                      .mono()
                      .color('#ff5000')
                  ),
                  Divider(),
                  Row({ justify: 'between', align: 'end' }).children(
                    Text(() => `共省 ¥${m.totalSaved}`).font(12).bold().color('#059669'),
                    Row({ gap: 4, align: 'end' }).children(
                      Text('实付款：').font(13).bold(),
                      Text(() => `¥${m.finalPayable}`)
                        .font(22)
                        .bold()
                        .mono()
                        .color('#ff5000')
                    )
                  )
                ),

              Button(() => `立即结算 (${m.checkedCartItems.length})`)
                .id('submit-checkout-btn')
                .round('full')
                .padY(11)
                .border('none')
                .bg('linear-gradient(90deg, #ff5000 0%, #ff0036 100%)')
                .color('#ffffff')
                .font(15)
                .bold()
                .disabled(() => m.checkedCartItems.length === 0)
                .onPress(m.checkoutOrder)
            ),
        })
      ),
  })
);

export const FloatingToastPortal = view(TaobaoMallModel, (m) =>
  Match(() => Boolean(m.toastMessage), {
    then: () =>
      Portal('body', () =>
        Box()
          .padX(18)
          .padY(10)
          .round('full')
          .bg('#111827')
          .color('#ffffff')
          .shadow('0 10px 30px rgba(0,0,0,0.3)')
          .class('kanso-toast-pill')
          .children(Text(() => `✨ ${m.toastMessage}`).font(13).bold())
      ),
  })
);
