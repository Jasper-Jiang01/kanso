import {
  Badge,
  Box,
  Button,
  Checkbox,
  Column,
  Dialog,
  Divider,
  For,
  Image,
  Label,
  Portal,
  Row,
  Spacer,
  Text,
  When,
  view,
} from '@kanso/core';
import { TaobaoMallModel } from '../models/mall';

export const ProductSkuDialog = view(TaobaoMallModel, (m) =>
  Dialog({
    open: m.detailProduct !== null,
    onClose: m.closeDetail,
    title: '选择宝贝规格',
    content: () => {
      const p = m.detailProduct;
      if (!p) return Text('');
      return Column(
        { gap: 14 },
        Row(
          { justify: 'between', align: 'start', gap: 12 },
          Image(p.coverSvg).width(120).height(92).radius(10).shrink(0),
          Column(
            { gap: 4 },
            Row(
              { gap: 6 },
              p.isTmall ? Badge('天猫旗舰').bg('#ff0036').color('#ffffff') : Badge('淘宝好店'),
              Text(p.shop).font(12).muted()
            ).middle(),
            Text(p.title).font(14).bold().clamp(2),
            Row(
              { gap: 6, align: 'end' },
              Text(`¥${m.detailUnitPrice}`).font(24).bold().mono().color('#ff5000'),
              Badge('每满300减40').bg('#fff1e6').color('#ff5000').font(11)
            )
          ).grow(),
          Button('✕').ghost().click(m.closeDetail)
        ),

        Text(p.subtitle).font(12).muted(),
        Divider(),

        Column(
          { gap: 8 },
          Text('选择款式 / 规格：').font(13).bold(),
          Column(
            { gap: 6 },
            ...p.skus.map((sku, idx) =>
              Row(
                Text(sku.label).font(13).bold(),
                Text(sku.deltaPrice > 0 ? `+¥${sku.deltaPrice}` : '标准价').font(12).mono()
              )
                .between()
                .padX(12)
                .padY(8)
                .radius(8)
                .pointer()
                .border('1px solid var(--k-border)')
                .bg(m.selectedSkuIdx === idx ? '#fff1e6' : 'var(--k-panel)')
                .color(m.selectedSkuIdx === idx ? '#ff5000' : 'var(--k-text)')
                .click(() => m.selectSku(idx))
            )
          )
        ),

        Row(
          Text('购买数量：').font(13).bold(),
          Row(
            { gap: 8 },
            Button('−').padX(10).padY(4).click(() => m.changeDetailQty(-1)),
            Text(m.detailQty).font(15).bold().mono().tabular().padX(8),
            Button('+').padX(10).padY(4).click(() => m.changeDetailQty(1))
          ).middle()
        ).between(),

        Divider(),

        Row(
          { gap: 10 },
          Button('加入购物车')
            .id('confirm-add-cart-btn')
            .grow()
            .pill()
            .padY(10)
            .border('none')
            .bg('linear-gradient(90deg, #ffd000 0%, #ff9000 100%)')
            .color('#111827')
            .bold()
            .click(() => m.quickAddToCart(p, m.selectedSkuIdx, m.detailQty)),
          Button('立即加购结算')
            .grow()
            .pill()
            .padY(10)
            .border('none')
            .bg('linear-gradient(90deg, #ff5000 0%, #ff0036 100%)')
            .color('#ffffff')
            .bold()
            .click(() => {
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
    open: m.cartOpen,
    onClose: m.closeCart,
    title: '淘宝购物车结算台',
    content: () =>
      Column(
        { gap: 12 },
        Row(
          Text('🛒 我的购物车').font(17).bold(),
          Badge(`共 ${m.cartTotalQty} 件`).bg('#fff1e6').color('#ff5000'),
          Spacer(),
          Button('✕').ghost().click(m.closeCart)
        )
          .gap(8)
          .middle(),

        Box(
          Text(
            m.crossStoreDiscount > 0
              ? `🎉 已享跨店满减 -¥${m.crossStoreDiscount}（再凑 ¥${m.nextTierGap} 可再减 ¥40）`
              : `🔥 跨店每满 ¥300 立减 ¥40，还差 ¥${m.nextTierGap} 即可立减！`
          )
            .font(12)
            .bold()
            .color('#e11d48')
        )
          .padX(12)
          .padY(8)
          .radius(8)
          .bg('#fff1f2')
          .border('1px solid #fecdd3'),

        When(
          m.cartItems.length > 0,
          Column(
            { gap: 10 },
            Row(
              Label().children(
                Checkbox().checked(m.allCartChecked).onChange(m.toggleAllCart),
                Text('全选宝贝').font(13).bold()
              ),
              Text(`已选 ${m.checkedCartItems.length} 款`).font(12).muted()
            ).between(),

            Column(
              { gap: 8 },
              For(m.cartItems, 'key', (item) =>
                Row(
                  { gap: 10 },
                  Checkbox()
                    .checked(item.checked)
                    .onChange(() => m.toggleCartItem(item.key)),
                  Image(item.coverSvg).width(56).height(44).radius(6).shrink(0),
                  Column(
                    { gap: 2 },
                    Text(item.title).font(12).bold().clamp(1),
                    Badge(item.skuLabel).font(10),
                    Text(`¥${item.unitPrice}`).font(14).bold().mono().color('#ff5000')
                  ).grow(),
                  Row(
                    { gap: 4 },
                    Button('−')
                      .padX(8)
                      .padY(2)
                      .click(() => m.updateCartQty(item.key, -1)),
                    Text(item.qty).font(13).bold().mono().padX(4),
                    Button('+')
                      .padX(8)
                      .padY(2)
                      .click(() => m.updateCartQty(item.key, 1)),
                    Button('删')
                      .ghost()
                      .color('#ef4444')
                      .padX(6)
                      .click(() => m.removeCartItem(item.key))
                  )
                    .middle()
                    .shrink(0)
                )
                  .middle()
                  .panel()
                  .pad(10)
                  .radius(10)
              )
            )
              .maxHeight(250)
              .scrollY(),

            Divider(),

            Column(
              { gap: 4 },
              Row(Text('商品总额').font(12).muted(), Text(`¥${m.rawSubtotal}`).font(12).mono()).between(),
              Row(
                Text('跨店每满300减40').font(12).muted(),
                Text(`-¥${m.crossStoreDiscount}`).font(12).mono().color('#ff0036')
              ).between(),
              Row(
                Text('88VIP 专享无门槛红包').font(12).muted(),
                Text(
                  m.couponDiscount > 0
                    ? `-¥${m.couponDiscount}`
                    : m.vipCouponClaimed
                      ? '满¥50可用'
                      : '首页右侧可免费领¥25'
                )
                  .font(12)
                  .mono()
                  .color('#ff5000')
              ).between(),
              Divider(),
              Row(
                { justify: 'between', align: 'end' },
                Text(`共省 ¥${m.totalSaved}`).font(12).bold().success(),
                Row(
                  { gap: 4, align: 'end' },
                  Text('实付款：').font(13).bold(),
                  Text(`¥${m.finalPayable}`).font(22).bold().mono().color('#ff5000')
                )
              )
            )
              .panel()
              .pad(12)
              .radius(10),

            Button(`立即结算 (${m.checkedCartItems.length})`)
              .id('submit-checkout-btn')
              .pill()
              .padY(11)
              .border('none')
              .bg('linear-gradient(90deg, #ff5000 0%, #ff0036 100%)')
              .color('#ffffff')
              .font(15)
              .bold()
              .disabled(m.checkedCartItems.length === 0)
              .click(m.checkoutOrder)
          ),
          Column(
            { align: 'center', gap: 10, pad: 32 },
            Text('购物车还是空的，去逛逛心仪宝贝吧～').muted().font(13),
            Button('继续逛淘宝').primary().click(m.closeCart)
          )
        )
      ),
  })
);

export const FloatingToastPortal = view(TaobaoMallModel, (m) =>
  When(
    m.toastMessage,
    Portal('body', () =>
      Box(Text(`✨ ${m.toastMessage}`).font(13).bold())
        .padX(18)
        .padY(10)
        .pill()
        .bg('#111827')
        .color('#ffffff')
        .shadow('0 10px 30px rgba(0,0,0,0.3)')
        .css({
          position: 'fixed',
          top: 58,
          left: '50%',
          transform: 'translateX(-50%)',
          zIndex: 9999,
        })
    )
  )
);
