import { Column, view } from '@kanso/core';
import { VivoStore } from '../models/vivo-store.js';
import { DiscoverSection, ExploreSection } from './discover-explore.js';
import { FloatingToolsAndModals, VivoFooter } from './footer-overlays.js';
import { MainStickyHeader, TopUtilityBar } from './header.js';
import { BannerCardsSection, HeroSection } from './hero-banners.js';

export const VivoApp = view(VivoStore, (m) =>
  Column()
    .fullWidth()
    .bg('#ffffff')
    .color('#242933')
    .css({
      minHeight: '100vh',
      fontFamily:
        '"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", -apple-system, BlinkMacSystemFont, sans-serif',
    })
    .children(
      TopUtilityBar(m),
      MainStickyHeader(m),
      HeroSection(m),
      BannerCardsSection(m),
      DiscoverSection(m),
      ExploreSection(m),
      VivoFooter(m),
      FloatingToolsAndModals(m)
    )
);
