import {
  Box,
  Button,
  Column,
  Image,
  Row,
  Stack,
  Svg,
  Text,
  keyframes,
} from '@kanso/core';
import { BANNER_CARDS, HERO_SPEC, VIVO_SVGS, type BannerCardSpec } from '../data/vivo-data.js';
import type { VivoStoreType } from '../models/vivo-store.js';

const chevronBob = keyframes('vivoChevronBob', {
  '0%': { transform: 'translateY(0px)' },
  '50%': { transform: 'translateY(5px)' },
  '100%': { transform: 'translateY(0px)' },
});

export function CapsuleArrowButton(label: string, onTap: () => void) {
  return Button()
    .unstyled()
    .group()
    .gap(10)
    .click(onTap)
    .children(
      Text(label)
        .font(18)
        .color('#242933')
        .groupHover({ color: '#415fff' })
        .transition('color .2s ease')
        .css({ fontWeight: 400 }),
      Box()
        .width(36)
        .height(22)
        .pill()
        .border('1.8px solid #242933')
        .color('#242933')
        .groupHover({ bg: '#415fff', borderColor: '#415fff', color: '#ffffff' })
        .transition('background-color .2s ease, border-color .2s ease, color .2s ease')
        .css({
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
        })
        .children(Svg(VIVO_SVGS.arrowRight))
    );
}

function CardCapsuleCta(label: string) {
  return Row({ gap: 10 })
    .middle()
    .children(
      Text(label)
        .font(18)
        .color('#242933')
        .groupHover({ color: '#415fff' })
        .transition('color .2s ease'),
      Box()
        .width(36)
        .height(22)
        .pill()
        .border('1.8px solid #242933')
        .color('#242933')
        .groupHover({ bg: '#415fff', borderColor: '#415fff', color: '#ffffff' })
        .transition('background-color .2s ease, border-color .2s ease, color .2s ease')
        .css({
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
        })
        .children(Svg(VIVO_SVGS.arrowRight))
    );
}

export function HeroSection(m: VivoStoreType) {
  return Stack()
    .as('section')
    .fullWidth()
    .height(698)
    .bg('#f7f7f7')
    .clip()
    .css({ marginTop: -86, position: 'relative' })
    .children(
      Image(HERO_SPEC.bgImgUrl)
        .fullWidth()
        .height(698)
        .alt(HERO_SPEC.titleAlt)
        .css({ objectFit: 'cover', objectPosition: 'center center' }),
      Box()
        .maxWidth(1280)
        .fullWidth()
        .height(698)
        .center()
        .css({ position: 'relative' })
        .children(
          Column()
            .align('start')
            .css({ paddingTop: 228 })
            .children(
              Image(HERO_SPEC.titleSvgUrl)
                .width(300)
                .height(34)
                .alt(HERO_SPEC.titleAlt)
                .fit('contain'),
              Text(HERO_SPEC.subtitle)
                .font(24)
                .color('#242933')
                .css({
                  marginTop: 14,
                  fontWeight: 400,
                  letterSpacing: '0.5px',
                }),
              Row({ gap: 36 })
                .middle()
                .css({ marginTop: 46 })
                .children(
                  CapsuleArrowButton('了解更多', () =>
                    m.openProductById(HERO_SPEC.productId)
                  ),
                  CapsuleArrowButton('立即购买', () =>
                    m.openProductById(HERO_SPEC.productId)
                  )
                )
            ),
          // 底部居中“向下滑动”动效引导
          Button()
            .unstyled()
            .gap(10)
            .click(() => {
              const target = document.getElementById('vivo-banners');
              target?.scrollIntoView({ behavior: 'smooth' });
            })
            .css({
              position: 'absolute',
              bottom: 34,
              left: '50%',
              transform: 'translateX(-50%)',
            })
            .children(
              Text('向下滑动')
                .font(16)
                .color('#242933')
                .css({ fontWeight: 500 }),
              Svg(VIVO_SVGS.doubleChevronDown).animate(
                `${chevronBob} 1.6s ease-in-out infinite`
              )
            )
        )
    );
}

function BannerCard(m: VivoStoreType, card: BannerCardSpec) {
  return Stack()
    .fullWidth()
    .height(563)
    .radius(24)
    .bg('#f5f6f8')
    .clip()
    .group()
    .pointer()
    .hover({ shadow: '0 20px 44px rgba(36,41,51,0.08)' })
    .transition('box-shadow .35s ease')
    .click(() => m.openProductById(card.productId))
    .children(
      Image(card.bgImgUrl)
        .fullWidth()
        .height(563)
        .alt(card.titleAlt)
        .transition('transform .6s cubic-bezier(.22,1,.36,1)')
        .groupHover({ scale: 1.035 })
        .css({ objectFit: 'cover', objectPosition: 'center center' }),
      Box()
        .fullWidth()
        .height(563)
        .css({ position: 'relative' })
        .children(
          Column()
            .align('start')
            .css({
              position: 'absolute',
              top: 195,
              left: card.align === 'right' ? '54.4%' : 82,
            })
            .children(
              Image(card.titleSvgUrl)
                .width(card.titleWidth)
                .height(card.titleHeight)
                .alt(card.titleAlt)
                .fit('contain'),
              Text(card.subtitle)
                .font(22)
                .color('#242933')
                .css({ marginTop: 14, fontWeight: 400 }),
              Box()
                .css({ marginTop: 44 })
                .children(CardCapsuleCta(card.ctaLabel))
            )
        )
    );
}

export function BannerCardsSection(m: VivoStoreType) {
  return Box()
    .as('section')
    .id('vivo-banners')
    .fullWidth()
    .bg('#ffffff')
    .css({ padding: '120px 0 110px' })
    .children(
      Column(
        { gap: 40 },
        ...BANNER_CARDS.map((card) => BannerCard(m, card))
      )
        .maxWidth(1280)
        .fullWidth()
        .center()
    );
}
