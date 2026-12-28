import {
  Box,
  Column,
  Grid,
  Image,
  Picture,
  Stack,
  Text,
} from '@kanso/core';
import {
  DISCOVER_COLUMNS,
  EXPLORE_CARDS,
  type DiscoverCardSpec,
  type ExploreCardSpec,
} from '../data/vivo-data.js';
import type { VivoStoreType } from '../models/vivo-store.js';

function DiscoverCard(m: VivoStoreType, card: DiscoverCardSpec) {
  const h = card.tall ? 636 : 302;
  return Stack()
    .fullWidth()
    .height(h)
    .radius(24)
    .bg('#ffffff')
    .clip()
    .group()
    .pointer()
    .hover({ shadow: '0 18px 40px rgba(36,41,51,0.08)' })
    .transition('box-shadow .35s ease')
    .click(() => m.openProductById(card.productId))
    .children(
      Picture(card.imgUrl, { mobile: card.mobileImgUrl })
        .fullWidth()
        .height(h)
        .alt(card.title)
        .loading('lazy')
        .fit('cover')
        .transition('transform .55s cubic-bezier(.22,1,.36,1)')
        .groupHover({ scale: 1.04 }),
      Column({ gap: 6, justify: 'end' })
        .fullWidth()
        .height(h)
        .css({ padding: '32px 36px', position: 'relative' })
        .children(
          Text(card.title)
            .font(22)
            .color('#242933')
            .css({ fontWeight: 500, lineHeight: 1.3 }),
          Text(card.subtitle)
            .font(15)
            .color('#242933')
            .css({ fontWeight: 400, opacity: 0.88 })
        )
    );
}

export function DiscoverSection(m: VivoStoreType) {
  return Box()
    .as('section')
    .fullWidth()
    .bg('#f5f7fa')
    .css({ padding: '94px 0 110px' })
    .children(
      Column()
        .maxWidth(1280)
        .fullWidth()
        .center()
        .children(
          Text('发现更多')
            .heading(2)
            .font(36)
            .color('#242933')
            .css({ fontWeight: 500, letterSpacing: '0.4px', marginBottom: 42 }),
          Grid({ cols: 3, gap: 32 })
            .fullWidth()
            .children(
              Column(
                { gap: 32 },
                ...DISCOVER_COLUMNS.left.map((c) => DiscoverCard(m, c))
              ),
              DiscoverCard(m, DISCOVER_COLUMNS.center),
              Column(
                { gap: 32 },
                ...DISCOVER_COLUMNS.right.map((c) => DiscoverCard(m, c))
              )
            )
        )
    );
}

function ExploreCard(m: VivoStoreType, card: ExploreCardSpec) {
  return Stack()
    .fullWidth()
    .height(492)
    .radius(24)
    .bg('#181c24')
    .clip()
    .group()
    .pointer()
    .hover({ shadow: '0 20px 44px rgba(24,28,36,0.18)' })
    .transition('box-shadow .35s ease')
    .click(() => m.openExplore(card))
    .children(
      Image(card.imgUrl)
        .fullWidth()
        .height(492)
        .alt(card.title)
        .loading('lazy')
        .fit('cover')
        .transition('transform .6s cubic-bezier(.22,1,.36,1)')
        .groupHover({ scale: 1.05 }),
      Column({ gap: 8, justify: 'end' })
        .fullWidth()
        .height(492)
        .css({
          padding: '0 34px 38px',
          background:
            'linear-gradient(180deg, rgba(0,0,0,0) 48%, rgba(0,0,0,0.72) 100%)',
        })
        .children(
          Text(card.title)
            .font(24)
            .color('#ffffff')
            .css({ fontWeight: 600, lineHeight: 1.35 }),
          Text(card.subtitle)
            .font(18)
            .color('#ffffff')
            .css({ fontWeight: 500, opacity: 0.94, lineHeight: 1.4 })
        )
    );
}

export function ExploreSection(m: VivoStoreType) {
  return Box()
    .as('section')
    .fullWidth()
    .bg('#ffffff')
    .css({ padding: '82px 0 92px' })
    .children(
      Column()
        .maxWidth(1280)
        .fullWidth()
        .center()
        .children(
          Text('探索vivo')
            .heading(2)
            .font(36)
            .color('#242933')
            .css({ fontWeight: 500, letterSpacing: '0.4px', marginBottom: 42 }),
          Grid(
            { cols: 4, gap: 16 },
            ...EXPLORE_CARDS.map((card) => ExploreCard(m, card))
          ).fullWidth()
        )
    );
}
