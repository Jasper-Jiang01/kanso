import {
  Badge,
  Box,
  Button,
  Column,
  For,
  Grid,
  Image,
  Input,
  Row,
  Spacer,
  Svg,
  Text,
  When,
} from '@kanso/core';
import {
  APP_QR_IMAGE,
  MAIN_NAV_ITEMS,
  SEARCH_HOT_KEYWORDS,
  TOP_UTILITY_LEFT,
  VIVO_SVGS,
} from '../data/vivo-data.js';
import type { VivoStoreType } from '../models/vivo-store.js';

export function TopUtilityBar(m: VivoStoreType) {
  return Box()
    .as('div')
    .fullWidth()
    .height(40)
    .bg('#242933')
    .css({ position: 'relative', zIndex: 70 })
    .children(
      Row()
        .maxWidth(1280)
        .fullWidth()
        .height(40)
        .center()
        .between()
        .children(
          Row(
            { gap: 42 },
            ...TOP_UTILITY_LEFT.map((label) =>
              Button(label)
                .unstyled()
                .height(40)
                .font(12)
                .color('#8a8f99')
                .hover({ color: '#ffffff' })
                .transition('color .2s ease')
                .css({ fontWeight: 500 })
                .click(() => m.showToast(`已切换至 vivo ${label} 频道`))
            )
          ).middle(),
          Row({ gap: 24 })
            .middle()
            .children(
              // 下载APP + 悬浮二维码卡片
              Box()
                .css({ position: 'relative', height: 40, display: 'flex', alignItems: 'center' })
                .enter(() => m.setAppQr(true))
                .leave(() => m.setAppQr(false))
                .children(
                  Button()
                    .unstyled()
                    .gap(6)
                    .height(40)
                    .font(12)
                    .color('#8a8f99')
                    .hover({ color: '#ffffff' })
                    .transition('color .2s ease')
                    .children(Svg(VIVO_SVGS.downloadCircle), Text('下载APP')),
                  When(
                    () => m.appQrOpen,
                    () =>
                      Column({ gap: 10, align: 'center' })
                        .bg('#ffffff')
                        .pad(18)
                        .radius(16)
                        .shadow('0 14px 36px rgba(0,0,0,0.14)')
                        .css({
                          position: 'absolute',
                          top: 40,
                          left: '50%',
                          transform: 'translateX(-50%)',
                          width: 176,
                          zIndex: 90,
                        })
                        .children(
                          Image(APP_QR_IMAGE)
                            .size(132)
                            .radius(8)
                            .alt('vivo官网APP二维码'),
                          Text('扫描下载 vivo官网APP').font(12).color('#8a8f99')
                        )
                  )
                ),
              Box().width(1).height(12).bg('rgba(138,143,153,0.35)'),
              Button()
                .unstyled()
                .gap(6)
                .height(40)
                .font(12)
                .color('#8a8f99')
                .hover({ color: '#ffffff' })
                .transition('color .2s ease')
                .click(() => m.toggleCart(true))
                .children(
                  Text('购物车'),
                  When(
                    () => m.cartCount > 0,
                    () =>
                      Badge(() => m.cartCount)
                        .bg('#415fff')
                        .color('#ffffff')
                        .border('none')
                        .css({ padding: '0 6px', height: 16, fontSize: 11 })
                  )
                ),
              // 个人中心 + 登录/注册下拉
              Box()
                .css({ position: 'relative', height: 40, display: 'flex', alignItems: 'center' })
                .enter(() => m.setAccountMenu(true))
                .leave(() => m.setAccountMenu(false))
                .children(
                  Button('个人中心')
                    .unstyled()
                    .height(40)
                    .font(12)
                    .color('#8a8f99')
                    .hover({ color: '#ffffff' })
                    .transition('color .2s ease'),
                  When(
                    () => m.accountMenuOpen,
                    () =>
                      Column({ gap: 4 })
                        .bg('#ffffff')
                        .pad(8)
                        .radius(14)
                        .shadow('0 14px 36px rgba(0,0,0,0.14)')
                        .css({
                          position: 'absolute',
                          top: 40,
                          right: 0,
                          width: 136,
                          zIndex: 90,
                        })
                        .children(
                          Button('登录')
                            .unstyled()
                            .fullWidth()
                            .height(38)
                            .radius(8)
                            .font(14)
                            .color('#242933')
                            .hover({ bg: '#f5f7fa', color: '#415fff' })
                            .click(() => m.showToast('欢迎登录 vivo 账号中心')),
                          Button('注册')
                            .unstyled()
                            .fullWidth()
                            .height(38)
                            .radius(8)
                            .font(14)
                            .color('#242933')
                            .hover({ bg: '#f5f7fa', color: '#415fff' })
                            .click(() => m.showToast('欢迎注册 vivo 通行证'))
                        )
                  )
                )
            )
        )
    );
}

function SeriesMegaMenu(m: VivoStoreType) {
  return Box()
    .fullWidth()
    .bg('#ffffff')
    .shadow('0 24px 48px rgba(36,41,51,0.07)')
    .css({
      position: 'absolute',
      top: 86,
      left: 0,
      borderRadius: '0 0 28px 28px',
      zIndex: 62,
    })
    .children(
      Column()
        .maxWidth(1280)
        .fullWidth()
        .center()
        .css({ padding: '22px 0 34px' })
        .children(
          Grid({ cols: 7, gap: 15 })
            .fullWidth()
            .children(
              For(
                () => m.visibleSeriesProducts,
                (prod) =>
                  Column({ gap: 14, align: 'center' })
                    .group()
                    .pointer()
                    .click(() => m.openProduct(prod()))
                    .children(
                      Box()
                        .fullWidth()
                        .height(176)
                        .radius(18)
                        .bg('#f7f8fa')
                        .groupHover({ bg: '#f0f3f8' })
                        .transition('background-color .25s ease')
                        .css({
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          position: 'relative',
                        })
                        .children(
                          When(
                            () => Boolean(prod.frontImg) && !prod.wideSingle,
                            () =>
                              Row()
                                .middle()
                                .justify('center')
                                .children(
                                  Image(() => prod.backImg)
                                    .width(62)
                                    .height(138)
                                    .alt('背面机身')
                                    .transition('transform .35s cubic-bezier(.22,1,.36,1)')
                                    .groupHover({ translateY: -3 })
                                    .css({ objectFit: 'contain' }),
                                  Image(() => prod.frontImg ?? prod.backImg)
                                    .width(62)
                                    .height(138)
                                    .alt('正面屏幕')
                                    .transition('transform .35s cubic-bezier(.22,1,.36,1)')
                                    .groupHover({ scale: 1.04, translateY: -3 })
                                    .css({ objectFit: 'contain', marginLeft: -10 })
                                ),
                            () =>
                              Image(() => prod.backImg)
                                .width(124)
                                .height(136)
                                .alt('产品缩略图')
                                .transition('transform .35s cubic-bezier(.22,1,.36,1)')
                                .groupHover({ scale: 1.05 })
                                .css({ objectFit: 'contain' })
                          )
                        ),
                      Row({ gap: 5 })
                        .middle()
                        .justify('center')
                        .fullWidth()
                        .children(
                          Text(() => prod.name)
                            .font(13)
                            .color('#242933')
                            .groupHover({ color: '#415fff' })
                            .transition('color .2s ease')
                            .clamp(1)
                            .css({ textAlign: 'center', fontWeight: 400 }),
                          When(
                            () => prod.isNew,
                            () =>
                              Text('NEW')
                                .font(10)
                                .color('#575c66')
                                .pill()
                                .border('1px solid #8a8f99')
                                .shrink(0)
                                .css({
                                  padding: '0 6px',
                                  lineHeight: '15px',
                                  letterSpacing: '0.3px',
                                })
                          )
                        )
                    )
              )
            ),
          // 底部左右切换箭头 + 全部机型 / 对比机型胶囊栏
          Row()
            .fullWidth()
            .between()
            .css({ marginTop: 28, height: 44 })
            .children(
              Button()
                .unstyled()
                .width(56)
                .height(36)
                .pill()
                .bg('#f7f8fa')
                .color(() => (m.canPrevSeries ? '#242933' : '#c5c9d1'))
                .hover({ bg: '#eef1f6' })
                .disabled(() => !m.canPrevSeries)
                .aria('label', '上一页机型')
                .click(() => m.prevSeriesPage())
                .children(Svg(VIVO_SVGS.arrowLeft)),
              Row({ gap: 22 })
                .height(44)
                .padX(28)
                .pill()
                .bg('#f7f8fa')
                .middle()
                .children(
                  Button()
                    .unstyled()
                    .gap(8)
                    .font(14)
                    .color('#242933')
                    .hover({ color: '#415fff' })
                    .transition('color .2s ease')
                    .click(() => {
                      const first = m.visibleSeriesProducts[0];
                      if (first) m.openProduct(first);
                    })
                    .children(
                      Svg(VIVO_SVGS.allModelsDots),
                      Text(() => m.currentSeriesSpec?.allLabel ?? '全部机型')
                    ),
                  When(
                    () => Boolean(m.currentSeriesSpec?.compareLabel),
                    () =>
                      Row({ gap: 22 })
                        .middle()
                        .children(
                          Box().width(1).height(14).bg('#dcdfe6'),
                          Button()
                            .unstyled()
                            .gap(8)
                            .font(14)
                            .color('#242933')
                            .hover({ color: '#415fff' })
                            .transition('color .2s ease')
                            .click(() =>
                              m.showToast(
                                `已打开 ${m.currentSeriesSpec?.compareLabel ?? '机型对比'}`
                              )
                            )
                            .children(
                              Svg(VIVO_SVGS.comparePhones),
                              Text(() => m.currentSeriesSpec?.compareLabel ?? '')
                            )
                        )
                  )
                ),
              Button()
                .unstyled()
                .width(56)
                .height(36)
                .pill()
                .bg('#f7f8fa')
                .color(() => (m.canNextSeries ? '#242933' : '#c5c9d1'))
                .hover({ bg: '#eef1f6' })
                .disabled(() => !m.canNextSeries)
                .aria('label', '下一页机型')
                .click(() => m.nextSeriesPage())
                .children(Svg(VIVO_SVGS.arrowRight))
            )
        )
    );
}

function SearchDrawerSheet(m: VivoStoreType) {
  return Box()
    .fullWidth()
    .bg('#ffffff')
    .shadow('0 24px 48px rgba(36,41,51,0.08)')
    .css({
      position: 'absolute',
      top: 86,
      left: 0,
      borderRadius: '0 0 28px 28px',
      borderTop: '1px solid rgba(0,0,0,0.04)',
      zIndex: 63,
    })
    .children(
      Column({ gap: 16 })
        .maxWidth(680)
        .fullWidth()
        .center()
        .css({ padding: '24px 0 36px' })
        .children(
          When(
            () => m.searchQuery.trim().length === 0,
            () =>
              Column({ gap: 14 }).children(
                Text('大家都在搜').font(12).color('#8a8f99'),
                Column({ gap: 4 }).children(
                  ...SEARCH_HOT_KEYWORDS.map((kw) =>
                    Button(kw)
                      .unstyled()
                      .fullWidth()
                      .height(38)
                      .padX(12)
                      .radius(10)
                      .font(14)
                      .color('#242933')
                      .hover({ bg: '#f5f7fa', color: '#415fff' })
                      .css({ justifyContent: 'flex-start' })
                      .click(() => m.setSearchQuery(kw.replace('vivo ', '').replace('系列', '')))
                  )
                )
              ),
            () =>
              Column({ gap: 10 }).children(
                Text(() => `匹配机型 (${m.searchResults.length})`)
                  .font(12)
                  .color('#8a8f99'),
                When(
                  () => m.searchResults.length > 0,
                  () =>
                    Column({ gap: 6 }).children(
                      For(
                        () => m.searchResults,
                        (item) =>
                          Row({ gap: 14 })
                            .pad(10)
                            .radius(12)
                            .middle()
                            .pointer()
                            .hover({ bg: '#f5f7fa' })
                            .click(() => m.openProduct(item()))
                            .children(
                              Image(() => item.frontImg ?? item.backImg)
                                .size(44)
                                .css({ objectFit: 'contain' }),
                              Column({ gap: 2 }).children(
                                Text(() => item.name)
                                  .font(14)
                                  .color('#242933')
                                  .css({ fontWeight: 500 }),
                                Text(() => item.tagline).font(12).color('#8a8f99')
                              ),
                              Spacer(),
                              Text(() => `¥${item.price} 起`)
                                .font(14)
                                .color('#415fff')
                                .css({ fontWeight: 500 })
                            )
                      )
                    ),
                  () =>
                    Text('未找到相关机型，试试搜索 S70、X500 或 Pad6')
                      .font(14)
                      .color('#8a8f99')
                      .padY(16)
                )
              )
          )
        )
    );
}

export function MainStickyHeader(m: VivoStoreType) {
  return Column()
    .as('header')
    .fullWidth()
    .sticky(0)
    .bg(() => (m.headerSolid ? 'rgba(255,255,255,0.97)' : 'transparent'))
    .shadow(() =>
      m.scrolled && !m.activeSeries && !m.searchOpen
        ? '0 4px 20px rgba(36,41,51,0.05)'
        : 'none'
    )
    .transition('background-color .25s ease, box-shadow .25s ease')
    .leave(() => m.closeSeries())
    .css({
      zIndex: 60,
      height: 86,
      backdropFilter: () => (m.headerSolid ? 'blur(16px)' : 'none'),
    })
    .children(
      Row()
        .maxWidth(1280)
        .fullWidth()
        .height(86)
        .center()
        .between()
        .children(
          // 左侧 vivo 官方几何字标
          Button()
            .unstyled()
            .color('#242933')
            .hover({ color: '#415fff' })
            .transition('color .2s ease')
            .aria('label', 'vivo首页')
            .click(() => {
              m.closeSeries();
              m.closeSearch();
              window.scrollTo({ top: 0, behavior: 'smooth' });
            })
            .children(Svg(VIVO_SVGS.logo)),

          // 中间导航区或搜索框
          When(
            () => !m.searchOpen,
            () =>
              Row(
                { gap: 46 },
                ...MAIN_NAV_ITEMS.map((nav) =>
                  Button(nav.label)
                    .unstyled()
                    .height(86)
                    .font(14)
                    .color(() =>
                      nav.seriesKey && m.activeSeries === nav.seriesKey
                        ? '#415fff'
                        : '#242933'
                    )
                    .hover({ color: '#415fff' })
                    .transition('color .2s ease')
                    .css({ fontWeight: 500 })
                    .enter(() => {
                      if (nav.seriesKey) m.openSeries(nav.seriesKey);
                      else m.closeSeries();
                    })
                    .click(() => {
                      if (nav.seriesKey) {
                        const first = SERIES_FIRST_ID[nav.seriesKey];
                        m.openProductById(first);
                      } else {
                        m.showToast(`正在打开 vivo ${nav.label}`);
                      }
                    })
                )
              ).middle(),
            () =>
              Row({ gap: 12 })
                .width(680)
                .height(44)
                .padX(16)
                .pill()
                .bg('#f5f7fa')
                .middle()
                .children(
                  Svg(VIVO_SVGS.search).color('#8a8f99'),
                  Input()
                    .autofocus()
                    .placeholder('搜索 vivo S70系列 / X500 Pro Max / vivo Pad6...')
                    .value(() => m.searchQuery)
                    .onInput((v) => m.setSearchQuery(v))
                    .grow()
                    .border('none')
                    .bg('transparent')
                    .font(14)
                    .color('#242933'),
                  Button()
                    .unstyled()
                    .size(28)
                    .pill()
                    .color('#8a8f99')
                    .hover({ color: '#242933', bg: '#e8ecf2' })
                    .aria('label', '关闭搜索')
                    .click(() => m.closeSearch())
                    .children(Svg(VIVO_SVGS.close))
                )
          ),

          // 右侧搜索触发器
          Button()
            .unstyled()
            .size(36)
            .color('#242933')
            .hover({ color: '#415fff' })
            .transition('color .2s ease')
            .aria('label', '搜索')
            .click(() => (m.searchOpen ? m.closeSearch() : m.openSearch()))
            .children(Svg(VIVO_SVGS.search))
        ),
      When(
        () => m.activeSeries !== null,
        () => SeriesMegaMenu(m)
      ),
      When(
        () => m.searchOpen,
        () => SearchDrawerSheet(m)
      )
    );
}

const SERIES_FIRST_ID = {
  x: 'x500-pro-max',
  s: 's70-pro',
  y: 'y700-pro-max',
  iqoo: 'iqoo-neo12',
  smart: 'vivo-pad6',
} as const;
