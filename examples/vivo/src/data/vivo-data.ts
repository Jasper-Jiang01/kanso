export type SeriesKey = 'x' | 's' | 'y' | 'iqoo' | 'smart';

export interface SeriesProduct {
  id: string;
  series: SeriesKey;
  name: string;
  isNew: boolean;
  backImg: string;
  frontImg?: string;
  wideSingle?: boolean;
  tagline: string;
  price: number;
}

export interface SeriesMenuSpec {
  key: SeriesKey;
  label: string;
  allLabel: string;
  compareLabel?: string;
  products: SeriesProduct[];
}

export interface NavItem {
  id: string;
  label: string;
  seriesKey?: SeriesKey;
}

export interface BannerCardSpec {
  id: string;
  titleAlt: string;
  titleSvgUrl: string;
  titleWidth: number;
  titleHeight: number;
  subtitle: string;
  ctaLabel: string;
  bgImgUrl: string;
  align: 'left' | 'right';
  productId: string;
}

export interface DiscoverCardSpec {
  id: string;
  title: string;
  subtitle: string;
  imgUrl: string;
  mobileImgUrl: string;
  tall?: boolean;
  productId: string;
}

export interface ExploreCardSpec {
  id: string;
  title: string;
  subtitle: string;
  imgUrl: string;
  detail: string;
}

export interface FooterColumnSpec {
  id: string;
  title: string;
  links: string[];
}

export interface SocialLinkSpec {
  id: string;
  name: string;
  iconUrl: string;
  hoverIconUrl: string;
  qrUrl?: string;
  qrHint?: string;
}

// Crisp geometric brand & UI SVG icons extracted from vivo.com.cn
export const VIVO_SVGS = {
  // Geometric vivo brand wordmark: rounded-apex Vs, 45-deg diamond dot on i, wide stadium o
  logo: `<svg width="106" height="28" viewBox="0 0 116 30" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M2.2 8.2H7.6L15.8 21.8L24 8.2H29.4L18.7 25.5C17.4 27.6 14.2 27.6 12.9 25.5L2.2 8.2Z" fill="currentColor"/><rect x="37.2" y="10.2" width="5.2" height="16.8" rx="1.6" fill="currentColor"/><rect x="39.8" y="1.4" width="4.8" height="4.8" rx="1.1" transform="rotate(45 39.8 1.4)" fill="currentColor"/><path d="M48.4 8.2H53.8L62 21.8L70.2 8.2H75.6L64.9 25.5C63.6 27.6 60.4 27.6 59.1 25.5L48.4 8.2Z" fill="currentColor"/><rect x="82.5" y="10.3" width="28.5" height="14.6" rx="7.3" stroke="currentColor" stroke-width="5"/></svg>`,
  downloadCircle: `<svg width="14" height="14" viewBox="0 0 16 16" fill="none"><circle cx="8" cy="8" r="6.6" stroke="currentColor" stroke-width="1.3"/><path d="M8 4.6V10.4M8 10.4L5.6 8M8 10.4L10.4 8" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  search: `<svg width="24" height="24" viewBox="0 0 28 28" fill="none"><path d="M22 13a6 6 0 0 0-6-6h-4a6 6 0 1 0 0 12h4a6 6 0 0 0 6-6Zm2 0a8 8 0 0 1-8 8h-4a8 8 0 1 1 0-16h4a8 8 0 0 1 8 8Z" fill="currentColor"/><path fill-rule="evenodd" clip-rule="evenodd" d="M15 19h3.561l4.53 4.31a.4.4 0 0 1-.276.69h-2.161a1 1 0 0 1-.69-.276L15 19Z" fill="currentColor"/></svg>`,
  close: `<svg width="16" height="16" viewBox="0 0 15 15" fill="none"><path d="M4.026 3.211c.144 0 .283.059.383.162L7.482 6.53l3.063-3.156c.101-.104.24-.163.385-.163h1.156c.19 0 .285.229.153.365L8.425 7.5l3.814 3.92a.214.214 0 0 1-.153.363h-1.155a.536.536 0 0 1-.385-.163L7.487 8.465 4.423 11.62a.537.537 0 0 1-.385.163H2.891a.214.214 0 0 1-.154-.364l3.81-3.926-3.8-3.918A.214.214 0 0 1 2.9 3.21h1.126Z" fill="currentColor"/></svg>`,
  arrowRight: `<svg width="10" height="14" viewBox="0 0 14 20" fill="none"><path fill-rule="evenodd" clip-rule="evenodd" d="M3.917 5.313a.293.293 0 0 1 .213-.493h.975c.242 0 .473.1.64.276l4.302 4.571a.488.488 0 0 1 0 .669l-4.303 4.571a.878.878 0 0 1-.639.277H4.13a.293.293 0 0 1-.213-.494l4.225-4.488a.293.293 0 0 0 0-.4L3.917 5.312Z" fill="currentColor"/></svg>`,
  arrowLeft: `<svg width="10" height="14" viewBox="0 0 14 20" fill="none"><path fill-rule="evenodd" clip-rule="evenodd" d="M10.083 5.313a.293.293 0 0 0-.213-.493h-.975a.878.878 0 0 0-.64.276L3.953 9.667a.488.488 0 0 0 0 .669l4.303 4.571c.166.177.397.277.639.277h.975a.293.293 0 0 0 .213-.494L5.858 10.2a.293.293 0 0 1 0-.4l4.225-4.488Z" fill="currentColor"/></svg>`,
  doubleChevronDown: `<svg width="16" height="18" viewBox="0 0 18 20" fill="none"><path d="M4 3.5L9 8.5L14 3.5" stroke="#575c66" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" opacity="0.45"/><path d="M4 10L9 15L14 10" stroke="#242933" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  allModelsDots: `<svg width="18" height="18" viewBox="0 0 20 20" fill="none"><rect x="2.2" y="3.5" width="15.6" height="13" rx="6.5" stroke="currentColor" stroke-width="1.5"/><circle cx="7" cy="10" r="1.1" fill="currentColor"/><circle cx="10" cy="10" r="1.1" fill="currentColor"/><circle cx="13" cy="10" r="1.1" fill="currentColor"/></svg>`,
  comparePhones: `<svg width="18" height="18" viewBox="0 0 20 20" fill="none"><rect x="3" y="3.2" width="8.5" height="13.6" rx="2.2" stroke="currentColor" stroke-width="1.5"/><path d="M11.5 6.2H14.8C16 6.2 17 7.2 17 8.4V14.6C17 15.8 16 16.8 14.8 16.8H9.8" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>`,
  chatBubble: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none"><rect x="3" y="4.5" width="18" height="13.5" rx="6.75" stroke="currentColor" stroke-width="1.6"/><circle cx="9.2" cy="11.2" r="1.15" fill="currentColor"/><circle cx="14.8" cy="11.2" r="1.15" fill="currentColor"/></svg>`,
  phoneCall: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none"><path d="M6.6 4.5H9.4L10.8 8.3L8.7 9.8C9.8 12.1 11.7 14 14 15.1L15.5 13L19.3 14.4V17.2C19.3 18.4 18.3 19.4 17.1 19.4C10.1 18.9 4.9 13.7 4.4 6.7C4.4 5.5 5.4 4.5 6.6 4.5Z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>`,
  vipSupport: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none"><path d="M5 13V11C5 7.134 8.134 4 12 4C15.866 4 19 7.134 19 11V13" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><rect x="3.5" y="12" width="3" height="5.5" rx="1.5" stroke="currentColor" stroke-width="1.5"/><rect x="17.5" y="12" width="3" height="5.5" rx="1.5" stroke="currentColor" stroke-width="1.5"/><path d="M18.5 17.5C18.5 19.2 16.4 20.2 13.5 20.2H11.5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>`,
  mailBox: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none"><rect x="3.5" y="5.5" width="17" height="13" rx="2.5" stroke="currentColor" stroke-width="1.6"/><path d="M4.5 7L12 12.2L19.5 7" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  followPlus: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none"><rect x="3.5" y="4.5" width="17" height="15" rx="3" stroke="currentColor" stroke-width="1.6"/><circle cx="10.2" cy="10.2" r="2.2" stroke="currentColor" stroke-width="1.5"/><path d="M6.6 16.2C7.3 14.6 8.6 13.8 10.2 13.8C11.8 13.8 13.1 14.6 13.8 16.2" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/><path d="M16.8 8.6V12.2M15 10.4H18.6" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>`,
  globe: `<svg width="16" height="16" viewBox="0 0 20 20" fill="none"><circle cx="10" cy="10" r="7.2" stroke="currentColor" stroke-width="1.3"/><ellipse cx="10" cy="10" rx="3.4" ry="7.2" stroke="currentColor" stroke-width="1.3"/><path d="M3.1 10H16.9" stroke="currentColor" stroke-width="1.3"/></svg>`,
  feedbackEdit: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none"><path d="M12 5H7.2C5.98 5 5 5.98 5 7.2V16.8C5 18.02 5.98 19 7.2 19H16.8C18.02 19 19 18.02 19 16.8V12" stroke="#242933" stroke-width="1.7" stroke-linecap="round"/><path d="M17.6 4.6L19.4 6.4L12.3 13.5H10.5V11.7L17.6 4.6Z" stroke="#242933" stroke-width="1.7" stroke-linejoin="round"/></svg>`,
  backTop: `<svg width="28" height="28" viewBox="0 0 48 48" fill="none"><path fill-rule="evenodd" clip-rule="evenodd" d="M14 26.668c0-.425.18-.83.497-1.115l8.834-7.95a1 1 0 0 1 1.338 0l8.834 7.95A1.5 1.5 0 0 1 34 26.668v1.71a.5.5 0 0 1-.834.371l-8.831-7.948a.5.5 0 0 0-.67 0l-8.83 7.948a.5.5 0 0 1-.835-.372v-1.709Z" fill="#242933"/></svg>`,
};

export const TOP_UTILITY_LEFT = ['品牌', 'OriginOS', '体验店', '官网社区'] as const;

export const APP_QR_IMAGE =
  'https://cn-exstatic-vivofs.iqoo.com/Br81IMbjh1IEtVmx/1753168266859/c092cf0613b0504e542cd7cd948ff1d5.png';

export const MAIN_NAV_ITEMS: NavItem[] = [
  { id: 'nav-x', label: 'X系列', seriesKey: 'x' },
  { id: 'nav-s', label: 'S系列', seriesKey: 's' },
  { id: 'nav-y', label: 'Y系列', seriesKey: 'y' },
  { id: 'nav-iqoo', label: 'iQOO手机', seriesKey: 'iqoo' },
  { id: 'nav-smart', label: '智能硬件', seriesKey: 'smart' },
  { id: 'nav-mall', label: '商城' },
  { id: 'nav-service', label: '服务' },
];

export const SERIES_MENUS: Record<SeriesKey, SeriesMenuSpec> = {
  x: {
    key: 'x',
    label: 'X系列',
    allLabel: '全部X机型',
    compareLabel: '对比X机型',
    products: [
      {
        id: 'x500-pro-max',
        series: 'x',
        name: 'X500 Pro Max',
        isNew: true,
        backImg: 'https://cn-exstatic-vivofs.iqoo.com/Br81IMbjh1IEtVmx/1788952873128/71087008a75d630fb68baf379286c58d.png',
        frontImg: 'https://cn-exstatic-vivofs.iqoo.com/Br81IMbjh1IEtVmx/1788952867569/8db534fe34139d685e8b3491a2464014.png',
        tagline: '蔡司2亿APO超级长焦 · 全焦段直出电影感',
        price: 6499,
      },
      {
        id: 'x500-pro',
        series: 'x',
        name: 'X500 Pro',
        isNew: true,
        backImg: 'https://cn-exstatic-vivofs.iqoo.com/Br81IMbjh1IEtVmx/1788953219901/d7ebdd1957fb929ce9fd6ef9b478dfa1.png',
        frontImg: 'https://cn-exstatic-vivofs.iqoo.com/Br81IMbjh1IEtVmx/1788953211393/c15ae42ec92e71c8c6a634339ef25f26.png',
        tagline: '蓝图影像芯片 V4 · 蔡司大师色彩屏',
        price: 5299,
      },
      {
        id: 'x500',
        series: 'x',
        name: 'X500',
        isNew: true,
        backImg: 'https://cn-exstatic-vivofs.iqoo.com/Br81IMbjh1IEtVmx/1788953298359/d4e136d55b7aff3936dd07e407be614d.png',
        frontImg: 'https://cn-exstatic-vivofs.iqoo.com/Br81IMbjh1IEtVmx/1788953292906/b64ccbf2f3eb9fd7182c4cade39a9598.png',
        tagline: '超薄直屏影像旗舰 · 蓝海续航系统',
        price: 4299,
      },
      {
        id: 'x-fold6',
        series: 'x',
        name: 'X Fold6',
        isNew: false,
        backImg: 'https://cn-exstatic-vivofs.iqoo.com/Br81IMbjh1IEtVmx/1781516227712/31f279fc466aaaa74d7ce91e7ea4dd07.png',
        wideSingle: true,
        tagline: '超能AI，随时展开 · 轻薄双芯折叠旗舰',
        price: 8999,
      },
      {
        id: 'x300-e',
        series: 'x',
        name: 'X300 E',
        isNew: false,
        backImg: 'https://cn-exstatic-vivofs.iqoo.com/Br81IMbjh1IEtVmx/1785118216063/11c59e5240005bcca2e7b823e6d87e71.png',
        frontImg: 'https://cn-exstatic-vivofs.iqoo.com/Br81IMbjh1IEtVmx/1785118209919/356aff8bb24dd87205f54533a0df5e10.png',
        tagline: '蔡司自然色彩人像 · 轻薄好手感',
        price: 3499,
      },
      {
        id: 'x300-ultra',
        series: 'x',
        name: 'X300 Ultra',
        isNew: false,
        backImg: 'https://cn-exstatic-vivofs.iqoo.com/Br81IMbjh1IEtVmx/1774255624983/b1f8ef2aaf8dd10fe601534bda8d91e2.png',
        frontImg: 'https://cn-exstatic-vivofs.iqoo.com/Br81IMbjh1IEtVmx/1774255620084/0d937ed6afa747073b921264a83bfb04.png',
        tagline: '蔡司全焦段专业影像旗舰',
        price: 6499,
      },
      {
        id: 'x300s',
        series: 'x',
        name: 'X300s',
        isNew: false,
        backImg: 'https://cn-exstatic-vivofs.iqoo.com/Br81IMbjh1IEtVmx/1774255521930/40ad0c07951f2ffbf2196b173ab2ad0c.png',
        frontImg: 'https://cn-exstatic-vivofs.iqoo.com/Br81IMbjh1IEtVmx/1774255517084/af532db10a559d595ac14b46c8bbc52d.png',
        tagline: '超清直屏旗舰 · 蓝晶×天玑旗舰芯',
        price: 3999,
      },
      {
        id: 'x300-pro',
        series: 'x',
        name: 'X300 Pro',
        isNew: false,
        backImg: 'https://cn-exstatic-vivofs.iqoo.com/Br81IMbjh1IEtVmx/1760497819028/a06d7204b6fd87d4c3ae2441c506677e.png',
        frontImg: 'https://cn-exstatic-vivofs.iqoo.com/Br81IMbjh1IEtVmx/1760497812680/3d7f9edf7e610acde3d69baf889d5717.png',
        tagline: '蔡司APO超级潜望长焦旗舰',
        price: 5299,
      },
    ],
  },
  s: {
    key: 's',
    label: 'S系列',
    allLabel: '全部S机型',
    compareLabel: '对比S机型',
    products: [
      {
        id: 's70-pro',
        series: 's',
        name: 'S70旗舰版',
        isNew: true,
        backImg: 'https://cn-exstatic-vivofs.iqoo.com/Br81IMbjh1IEtVmx/1796608692331/a02113a86acabd3472c1cf8e1076ec91.png',
        frontImg: 'https://cn-exstatic-vivofs.iqoo.com/Br81IMbjh1IEtVmx/1796608686542/b50ac6e8a46bd6e581299a68f8eefc16.png',
        tagline: '4K闪光原相机 · 影棚级柔光人像旗舰',
        price: 3299,
      },
      {
        id: 's70',
        series: 's',
        name: 'S70',
        isNew: true,
        backImg: 'https://cn-exstatic-vivofs.iqoo.com/Br81IMbjh1IEtVmx/1796608976280/afc1ed4fce33fa4c26d908e9cf101332.png',
        frontImg: 'https://cn-exstatic-vivofs.iqoo.com/Br81IMbjh1IEtVmx/1796608969433/458db43ae7c2e325989bf62f5f5b1092.png',
        tagline: '4K闪光原相机 · 6500mAh超薄蓝海电池',
        price: 2499,
      },
      {
        id: 's60',
        series: 's',
        name: 'S60',
        isNew: false,
        backImg: 'https://cn-exstatic-vivofs.iqoo.com/Br81IMbjh1IEtVmx/1780059798454/a05ed97a7b11f90e0be7c847ab1d82ea.png',
        frontImg: 'https://cn-exstatic-vivofs.iqoo.com/Br81IMbjh1IEtVmx/1780059772027/c8ef4703c18056375950390770336476.png',
        tagline: '全焦段影棚级柔光人像 · 轻薄长续航',
        price: 2299,
      },
      {
        id: 's60-vitality',
        series: 's',
        name: 'S60 元气版',
        isNew: false,
        backImg: 'https://cn-exstatic-vivofs.iqoo.com/Br81IMbjh1IEtVmx/1780059859121/6b665ed46b57e4f522b51987a511b8db.png',
        frontImg: 'https://cn-exstatic-vivofs.iqoo.com/Br81IMbjh1IEtVmx/1780059833390/fc6f75e76533573460b2b53c7748ba06.png',
        tagline: '多彩轻薄机身 · 超清柔光自拍',
        price: 1999,
      },
      {
        id: 's50-pro-mini',
        series: 's',
        name: 'S50 Pro mini',
        isNew: false,
        backImg: 'https://cn-exstatic-vivofs.iqoo.com/Br81IMbjh1IEtVmx/1764837624791/7907b9b4652e13f8d3c0d4933a46f152.png',
        frontImg: 'https://cn-exstatic-vivofs.iqoo.com/Br81IMbjh1IEtVmx/1764837607331/44311adfa8f3ab92c2a6ce334b753daf.png',
        tagline: '黄金小直屏 · 潜望长焦人像',
        price: 3199,
      },
      {
        id: 's50',
        series: 's',
        name: 'S50',
        isNew: false,
        backImg: 'https://cn-exstatic-vivofs.iqoo.com/Br81IMbjh1IEtVmx/1764837433615/8910130423c54ecda22628f74a32ff17.png',
        frontImg: 'https://cn-exstatic-vivofs.iqoo.com/Br81IMbjh1IEtVmx/1764837406788/f9497d08a990ae2526c5c878a2e05c53.png',
        tagline: '影棚级柔光环 · 超薄蓝海电池',
        price: 2199,
      },
      {
        id: 's30-pro-mini',
        series: 's',
        name: 'S30 Pro mini',
        isNew: false,
        backImg: 'https://wwwstatic.vivo.com.cn/vivoportal/files/image/navi/20250516/9d8bd988d8e473e7137524794ee6b539.png',
        frontImg: 'https://wwwstatic.vivo.com.cn/vivoportal/files/image/navi/20250516/f51f574aa8e1e513eac0afe846204972.png',
        tagline: '多彩小直屏 · 氛围感胶片人像',
        price: 2999,
      },
      {
        id: 's30',
        series: 's',
        name: 'S30',
        isNew: false,
        backImg: 'https://wwwstatic.vivo.com.cn/vivoportal/files/image/navi/20250516/001770aa6faa05d54b54a7bb403a6bb0.png',
        frontImg: 'https://wwwstatic.vivo.com.cn/vivoportal/files/image/navi/20250516/5b63bff28f0c7a91065c103eea43c17f.png',
        tagline: '果味多彩直屏 · 6500mAh蓝海续航',
        price: 2099,
      },
    ],
  },
  y: {
    key: 'y',
    label: 'Y系列',
    allLabel: '全部Y机型',
    compareLabel: '对比Y机型',
    products: [
      {
        id: 'y700-pro-max',
        series: 'y',
        name: 'Y700 Pro Max 新品预约',
        isNew: true,
        backImg: 'https://cn-exstatic-vivofs.iqoo.com/Br81IMbjh1IEtVmx/1798188749649/898b60bc6d63bc5886e371380c1f19e4.png',
        frontImg: 'https://cn-exstatic-vivofs.iqoo.com/Br81IMbjh1IEtVmx/1798188744916/50edaa93310fdaa48d094c25683cb66d.png',
        tagline: '携智能终端新品上市 · 超长续航金刚品质',
        price: 1999,
      },
      {
        id: 'y700-pro-lite',
        series: 'y',
        name: 'Y700 Pro 轻享版 新品预约',
        isNew: true,
        backImg: 'https://cn-exstatic-vivofs.iqoo.com/Br81IMbjh1IEtVmx/1798189066451/ac3ed373d05f278a331dd995356f12a8.png',
        frontImg: 'https://cn-exstatic-vivofs.iqoo.com/Br81IMbjh1IEtVmx/1798189059620/2c11b8db516957286a586b87466df6c3.png',
        tagline: '轻薄超大电池 · 满级抗摔防水',
        price: 1699,
      },
      {
        id: 'y600',
        series: 'y',
        name: 'Y600',
        isNew: true,
        backImg: 'https://cn-exstatic-vivofs.iqoo.com/Br81IMbjh1IEtVmx/1792666215834/dca02f425f67b7f2af72e7d8f4a22e33.png',
        frontImg: 'https://cn-exstatic-vivofs.iqoo.com/Br81IMbjh1IEtVmx/1792666210371/76ed5d896f9d03f331b511e59a9c4500.png',
        tagline: '7000mAh蓝海电池 · 全天候高亮护眼屏',
        price: 1399,
      },
      {
        id: 'y600i',
        series: 'y',
        name: 'Y600i',
        isNew: true,
        backImg: 'https://cn-exstatic-vivofs.iqoo.com/Br81IMbjh1IEtVmx/1789997570754/054e32334d71e906823bc6acadcd6e4b.png',
        frontImg: 'https://cn-exstatic-vivofs.iqoo.com/Br81IMbjh1IEtVmx/1789997564301/d5fea22f75f9e25d90c24123ee6f4d6c.png',
        tagline: '磐石抗摔结构 · 持久流畅五年耐用',
        price: 1199,
      },
      {
        id: 'y600-turbo',
        series: 'y',
        name: 'Y600 Turbo',
        isNew: false,
        backImg: 'https://cn-exstatic-vivofs.iqoo.com/Br81IMbjh1IEtVmx/1779674614682/cd5d7edda3cfff0b5a78b5ff42d1c6ec.png',
        frontImg: 'https://cn-exstatic-vivofs.iqoo.com/Br81IMbjh1IEtVmx/1779674608020/6c338c3e4ae286eb9c0837afb2c1ab60.png',
        tagline: '高能疾速芯 · 满级防水耐摔',
        price: 1599,
      },
      {
        id: 'y600-pro',
        series: 'y',
        name: 'Y600 Pro',
        isNew: false,
        backImg: 'https://cn-exstatic-vivofs.iqoo.com/Br81IMbjh1IEtVmx/1776829919889/5be6f1fcd7e10f71cf24423a32f5dede.png',
        frontImg: 'https://cn-exstatic-vivofs.iqoo.com/Br81IMbjh1IEtVmx/1776829914946/50c122e5a454710f6a40e2ff2f5465f7.png',
        tagline: '超薄等深微曲屏 · 越级旗舰质感',
        price: 1799,
      },
      {
        id: 'y6',
        series: 'y',
        name: 'Y6',
        isNew: false,
        backImg: 'https://cn-exstatic-vivofs.iqoo.com/Br81IMbjh1IEtVmx/1776154143295/85bf5b9a084cf24f1dcd411a97de3f99.png',
        frontImg: 'https://cn-exstatic-vivofs.iqoo.com/Br81IMbjh1IEtVmx/1776154132473/0fb96c9b78fc31f344a380b5a610b28a.png',
        tagline: '大音量超长待机国民好手机',
        price: 999,
      },
      {
        id: 'y60',
        series: 'y',
        name: 'Y60',
        isNew: false,
        backImg: 'https://cn-exstatic-vivofs.iqoo.com/Br81IMbjh1IEtVmx/1776154240856/7360976bbb69e6b329fce9f23191dc7f.png',
        frontImg: 'https://cn-exstatic-vivofs.iqoo.com/Br81IMbjh1IEtVmx/1776154227672/cc7b6deeb3f6599664865bf032f2edfa.png',
        tagline: '轻巧趁手 · 6000mAh耐用大电池',
        price: 1099,
      },
    ],
  },
  iqoo: {
    key: 'iqoo',
    label: 'iQOO手机',
    allLabel: '全部iQOO机型',
    compareLabel: '对比iQOO机型',
    products: [
      {
        id: 'iqoo-neo12',
        series: 'iqoo',
        name: 'iQOO Neo12',
        isNew: true,
        backImg: 'https://cn-exstatic-vivofs.iqoo.com/Br81IMbjh1IEtVmx/1793180481134/a17c87f5d8b794dd9bca4b1e70afec55.png',
        frontImg: 'https://cn-exstatic-vivofs.iqoo.com/Br81IMbjh1IEtVmx/1793180474506/6575c279da3b715a1b262e0600dfa3ec.png',
        tagline: '2K 185Hz 超冠屏 · 自研电竞芯片 Q3',
        price: 2699,
      },
      {
        id: 'iqoo-16',
        series: 'iqoo',
        name: 'iQOO 16',
        isNew: true,
        backImg: 'https://cn-exstatic-vivofs.iqoo.com/Br81IMbjh1IEtVmx/1790667751817/bcbe162d89833b1303b56ee91e813e57.png',
        frontImg: 'https://cn-exstatic-vivofs.iqoo.com/Br81IMbjh1IEtVmx/1790667746541/67f17193aac05fa2c0587825ddd0aae3.png',
        tagline: '骁龙至尊电竞旗舰 · Monster超核引擎',
        price: 4199,
      },
      {
        id: 'iqoo-neo11-ultra',
        series: 'iqoo',
        name: 'iQOO Neo11 至尊版',
        isNew: true,
        backImg: 'https://cn-exstatic-vivofs.iqoo.com/Br81IMbjh1IEtVmx/1786087199179/9cd9894341fce497fa947fa46366abcd.png',
        frontImg: 'https://cn-exstatic-vivofs.iqoo.com/Br81IMbjh1IEtVmx/1786087182202/15dfa00669760aaefc88134368c34ca1.png',
        tagline: '双芯满帧战神 · 120W超快闪充',
        price: 2999,
      },
      {
        id: 'iqoo-z11s',
        series: 'iqoo',
        name: 'iQOO Z11S',
        isNew: true,
        backImg: 'https://cn-exstatic-vivofs.iqoo.com/Br81IMbjh1IEtVmx/1786087082482/6909664ecc39d9d83d82638820f2cde2.png',
        frontImg: 'https://cn-exstatic-vivofs.iqoo.com/Br81IMbjh1IEtVmx/1786086843370/fe89241b53d860631d604bb0277bfd31.png',
        tagline: '越级长续航性能小钢炮',
        price: 1599,
      },
      {
        id: 'iqoo-z11i',
        series: 'iqoo',
        name: 'iQOO Z11i',
        isNew: false,
        backImg: 'https://cn-exstatic-vivofs.iqoo.com/Br81IMbjh1IEtVmx/1782696429654/8d4e376c1930c0349bf6b5347f79f4e7.png',
        frontImg: 'https://cn-exstatic-vivofs.iqoo.com/Br81IMbjh1IEtVmx/1782696273750/a95212518ce232b784aae23d4f74f88c.png',
        tagline: '高亮高刷护眼直屏 · 持久流畅',
        price: 1199,
      },
      {
        id: 'iqoo-15t',
        series: 'iqoo',
        name: 'iQOO 15T',
        isNew: false,
        backImg: 'https://cn-exstatic-vivofs.iqoo.com/Br81IMbjh1IEtVmx/1779263451269/3811985eedc9063bddaae2885aedd409.png',
        frontImg: 'https://cn-exstatic-vivofs.iqoo.com/Br81IMbjh1IEtVmx/1779263322949/116187385d1b21171ba5263734635db7.png',
        tagline: '直屏满血旗舰 · 超感冰穹散热',
        price: 3699,
      },
      {
        id: 'iqoo-z11',
        series: 'iqoo',
        name: 'iQOO Z11',
        isNew: false,
        backImg: 'https://cn-exstatic-vivofs.iqoo.com/Br81IMbjh1IEtVmx/1774514727455/38b49d1474c213d3363c4808a096f3e0.png',
        frontImg: 'https://cn-exstatic-vivofs.iqoo.com/Br81IMbjh1IEtVmx/1774514712892/86f3158f9781a30d2d5036add90def1a.png',
        tagline: '7300mAh超薄蓝海电池 · 144Hz护眼屏',
        price: 1499,
      },
      {
        id: 'iqoo-15-ultra',
        series: 'iqoo',
        name: 'iQOO 15 Ultra',
        isNew: false,
        backImg: 'https://cn-exstatic-vivofs.iqoo.com/Br81IMbjh1IEtVmx/1770196214633/bbec2b4b24fb418c756da029c7e0bac0.png',
        frontImg: 'https://cn-exstatic-vivofs.iqoo.com/Br81IMbjh1IEtVmx/1770196208830/557a9dc6fa6d31f0225fbdd8f65d1246.png',
        tagline: '巅峰性能与潜望影像全能旗舰',
        price: 5499,
      },
    ],
  },
  smart: {
    key: 'smart',
    label: '智能硬件',
    allLabel: '全部智能硬件',
    products: [
      {
        id: 'vivo-pad6',
        series: 'smart',
        name: 'vivo Pad6 新品预约',
        isNew: true,
        backImg: 'https://cn-exstatic-vivofs.iqoo.com/Br81IMbjh1IEtVmx/1798189459016/eb976f8999c2f6a70dc18be0428a50bc.png',
        wideSingle: true,
        tagline: '1元锁定超两千元新品权益 · AI生产力旗舰平板',
        price: 2999,
      },
      {
        id: 'vivo-pad-se2',
        series: 'smart',
        name: 'vivo Pad SE 2 新品预约',
        isNew: true,
        backImg: 'https://cn-exstatic-vivofs.iqoo.com/Br81IMbjh1IEtVmx/1798189533239/2189458cea2a64f13f24736873f7988c.png',
        wideSingle: true,
        tagline: '护眼学习大屏 · 轻薄一体金属机身',
        price: 1299,
      },
      {
        id: 'iqoo-pad-pro-88',
        series: 'smart',
        name: 'iQOO Pad Pro 8.8英寸',
        isNew: true,
        backImg: 'https://cn-exstatic-vivofs.iqoo.com/Br81IMbjh1IEtVmx/1793180712723/206d247949448cb16db9b98191c7739b.png',
        wideSingle: true,
        tagline: '8.8英寸黄金掌机尺寸 · 满帧高刷电竞平板',
        price: 2799,
      },
      {
        id: 'vivo-buds-clip',
        series: 'smart',
        name: 'vivo Buds Clip 耳夹耳机',
        isNew: true,
        backImg: 'https://cn-exstatic-vivofs.iqoo.com/Br81IMbjh1IEtVmx/1788951507720/736df5dacedea18d3d1a5c5db7c8b522.png',
        wideSingle: true,
        tagline: '微光小C环 · 零感舒适全天佩戴',
        price: 499,
      },
      {
        id: 'vivo-watch6',
        series: 'smart',
        name: 'vivo WATCH 6',
        isNew: true,
        backImg: 'https://cn-exstatic-vivofs.iqoo.com/Br81IMbjh1IEtVmx/1788951033773/97d99852c2cce4befe19d902a78b481f.png',
        wideSingle: true,
        tagline: '硬实力，专业随行 · 蓝河智能运动手表',
        price: 1099,
      },
      {
        id: 'iqoo-headset',
        series: 'smart',
        name: 'iQOO 头戴电竞耳机',
        isNew: true,
        backImg: 'https://cn-exstatic-vivofs.iqoo.com/Br81IMbjh1IEtVmx/1788832054778/352a920f6e4cd2554738c92b340ee0c1.png',
        wideSingle: true,
        tagline: '超低延迟空间音频 · 职业级听声辨位',
        price: 599,
      },
      {
        id: 'iqoo-pad-ultra',
        series: 'smart',
        name: 'iQOO Pad Ultra',
        isNew: true,
        backImg: 'https://cn-exstatic-vivofs.iqoo.com/Br81IMbjh1IEtVmx/1789544389731/8b9e09d0924a3ff721e180fc998f8bef.png',
        wideSingle: true,
        tagline: '13英寸3.1K巨幕 · PC级移动办公电竞',
        price: 3599,
      },
      {
        id: 'vivo-tws5-pro',
        series: 'smart',
        name: 'vivo TWS 5 Pro',
        isNew: false,
        backImg: 'https://cn-exstatic-vivofs.iqoo.com/Br81IMbjh1IEtVmx/1781517695880/ef06353b0fa07d927a51e75da24fc55d.png',
        wideSingle: true,
        tagline: 'Hi-Fi无损原音 · 55dB深海智慧降噪',
        price: 799,
      },
    ],
  },
};

export const ALL_PRODUCTS: SeriesProduct[] = Object.values(SERIES_MENUS).flatMap(
  (s) => s.products
);

export const HERO_SPEC = {
  titleAlt: 'vivo S70系列',
  titleSvgUrl:
    'https://cn-exstatic-vivofs.iqoo.com/Br81IMbjh1IEtVmx/1797232411641/4e1a7fb936bd8efbbafcb6b871e1b52f.svg',
  subtitle: '4K闪光原相机',
  bgImgUrl:
    'https://cn-exstatic-vivofs.iqoo.com/Br81IMbjh1IEtVmx/1797233212313/28f8f7836d803bf55056e262de60962f.jpg',
  productId: 's70-pro',
};

export const BANNER_CARDS: BannerCardSpec[] = [
  {
    id: 'banner-y700',
    titleAlt: 'vivo Y700 Pro Max',
    titleSvgUrl:
      'https://cn-exstatic-vivofs.iqoo.com/Br81IMbjh1IEtVmx/1798186786037/c29508587d18928639d35be32104b83c.svg',
    titleWidth: 438,
    titleHeight: 44,
    subtitle: '携智能终端新品上市',
    ctaLabel: '立即前往',
    bgImgUrl:
      'https://cn-exstatic-vivofs.iqoo.com/Br81IMbjh1IEtVmx/1798186819926/2968b2055754efe9d1218ead0a9b3029.jpg',
    align: 'right',
    productId: 'y700-pro-max',
  },
  {
    id: 'banner-pad6',
    titleAlt: 'vivo Pad6',
    titleSvgUrl:
      'https://cn-exstatic-vivofs.iqoo.com/Br81IMbjh1IEtVmx/1798187522743/5c11ddc86b6f2f06298cc2d65553ecb3.svg',
    titleWidth: 338,
    titleHeight: 44,
    subtitle: '1元锁定超两千元新品权益',
    ctaLabel: '立即前往',
    bgImgUrl:
      'https://cn-exstatic-vivofs.iqoo.com/Br81IMbjh1IEtVmx/1798187532764/3c024a2739d114e7b60c813e2e6e1b0d.jpg',
    align: 'left',
    productId: 'vivo-pad6',
  },
];

export const DISCOVER_COLUMNS: {
  left: DiscoverCardSpec[];
  center: DiscoverCardSpec;
  right: DiscoverCardSpec[];
} = {
  left: [
    {
      id: 'disc-watch6',
      title: 'vivo WATCH 6',
      subtitle: '硬实力，专业随行。',
      imgUrl:
        'https://cn-exstatic-vivofs.iqoo.com/Br81IMbjh1IEtVmx/1790067527692/eb2c35e4e33d3e1050c858fa89f2abad.jpg',
      mobileImgUrl:
        'https://cn-exstatic-vivofs.iqoo.com/Br81IMbjh1IEtVmx/1790141578482/4f1e1e83b870d917d45426bb8ef0b44f.jpg',
      productId: 'vivo-watch6',
    },
    {
      id: 'disc-fold6',
      title: 'X Fold6',
      subtitle: '超能AI，随时展开。',
      imgUrl:
        'https://cn-exstatic-vivofs.iqoo.com/Br81IMbjh1IEtVmx/1789377794980/feb81b70de20a6ed1b16257cfe752987.jpg',
      mobileImgUrl:
        'https://cn-exstatic-vivofs.iqoo.com/Br81IMbjh1IEtVmx/1789377627859/b823acd4d292f94c02808a4535d52b5a.jpg',
      productId: 'x-fold6',
    },
  ],
  center: {
    id: 'disc-x500',
    title: 'vivo X500系列',
    subtitle: '直出电影感',
    imgUrl:
      'https://cn-exstatic-vivofs.iqoo.com/Br81IMbjh1IEtVmx/1798187814899/ba338427fae41184bab2812b0997b7ba.jpg',
    mobileImgUrl:
      'https://cn-exstatic-vivofs.iqoo.com/Br81IMbjh1IEtVmx/1798187825262/5419997ef78279026c472d6bbda349f0.jpg',
    tall: true,
    productId: 'x500-pro-max',
  },
  right: [
    {
      id: 'disc-buds-clip',
      title: 'vivo Buds Clip 耳夹耳机',
      subtitle: '微光小C环',
      imgUrl:
        'https://cn-exstatic-vivofs.iqoo.com/Br81IMbjh1IEtVmx/1790135005453/46db22d03dbff287fbd96d08114d9082.jpg',
      mobileImgUrl:
        'https://cn-exstatic-vivofs.iqoo.com/Br81IMbjh1IEtVmx/1790135074802/71453614392ec37e9a8d93aae4f49994.jpg',
      productId: 'vivo-buds-clip',
    },
    {
      id: 'disc-iqoo-neo12',
      title: 'iQOO Neo12',
      subtitle: '2K 185Hz 超冠屏',
      imgUrl:
        'https://cn-exstatic-vivofs.iqoo.com/Br81IMbjh1IEtVmx/1793331246181/aa06e9cb13a1bd8ee5c92c6723810093.jpg',
      mobileImgUrl:
        'https://cn-exstatic-vivofs.iqoo.com/Br81IMbjh1IEtVmx/1793331273704/9e45a14b042c4caa083bb184c7b9db2f.jpg',
      productId: 'iqoo-neo12',
    },
  ],
};

export const EXPLORE_CARDS: ExploreCardSpec[] = [
  {
    id: 'exp-os',
    title: '系统',
    subtitle: '自然流畅，超有AI',
    imgUrl:
      'https://wwwresstatic.vivo.com.cn/vivoportal/files/resource/files/1741916091210/os.png',
    detail: 'OriginOS 蓝心大模型深度融合，原子岛直觉交互与不公平调度流畅引擎，让智能自然融入每一次触控。',
  },
  {
    id: 'exp-perf',
    title: '性能',
    subtitle: '探索自由连接的2030',
    imgUrl:
      'https://wwwresstatic.vivo.com.cn/vivoportal/files/resource/files/1741916091210/performance.png',
    detail: '6G 前瞻通信研究院与蓝晶芯片技术栈联合调校，突破端侧算力、能效与空天地一体连接边界。',
  },
  {
    id: 'exp-img',
    title: '影像',
    subtitle: '与用户同享影像创作的愉悦',
    imgUrl:
      'https://wwwresstatic.vivo.com.cn/vivoportal/files/resource/files/1741916091210/image.png',
    detail: '自研蓝图影像芯片协同蔡司 T* 镀膜与 APO 超级长焦，随手直出具有呼吸感与电影叙事感的人文大片。',
  },
  {
    id: 'exp-design',
    title: '设计',
    subtitle: '设计创新，美无止境',
    imgUrl:
      'https://wwwresstatic.vivo.com.cn/vivoportal/files/resource/files/1741916091210/design.png',
    detail: '秉承至简至臻东方美学，追求轻薄握感、微米级玻璃工艺与秩序感镜头模组的纯粹平衡。',
  },
];

export const FOOTER_COLUMNS: FooterColumnSpec[] = [
  {
    id: 'f-prod',
    title: '了解产品',
    links: ['X系列', 'S系列', 'Y系列', 'iQOO手机', '智能硬件', 'T系列', 'NEX系列'],
  },
  {
    id: 'f-buy',
    title: '在线购买',
    links: ['官方商城', '选购手机', '选购配件', '订单查询', '官网APP下载'],
  },
  {
    id: 'f-service',
    title: '服务支持',
    links: [
      '真伪查询',
      '服务网点',
      '查找手机',
      '常见问题',
      '服务政策',
      '环保回收',
      '安全公告',
      '服务隐私政策',
      'Log还原LUTs下载',
      'vivo 办公套件',
    ],
  },
  {
    id: 'f-biz',
    title: '商务合作',
    links: [
      '供应商协同平台',
      '开放平台',
      'vivo 企业业务',
      '廉正合规',
      '国补营业执照',
      '无线电发射设备销售备案',
    ],
  },
  {
    id: 'f-about',
    title: '关于vivo',
    links: [
      'vivo 简介',
      '工作机会',
      '新闻资讯',
      '隐私中心',
      '可持续发展',
      'vivo 蔡司影像',
      '蓝河操作系统',
      'vivo 通信',
      'vivo 智能车载',
    ],
  },
];

export const SOCIAL_LINKS: SocialLinkSpec[] = [
  {
    id: 'soc-weibo',
    name: '新浪微博',
    iconUrl: 'https://cn-exstatic-vivofs.iqoo.com/Br81IMbjh1IEtVmx/1753168227063/9c0529b8fe8e15bd0f9f10a417074576.svg',
    hoverIconUrl: 'https://cn-exstatic-vivofs.iqoo.com/Br81IMbjh1IEtVmx/1753168235547/613118a09ebfe6d16d49a4a3cd6f4d5e.svg',
  },
  {
    id: 'soc-wechat',
    name: '微信公众号',
    iconUrl: 'https://cn-exstatic-vivofs.iqoo.com/Br81IMbjh1IEtVmx/1753168461799/ceeacfb89afa646a34e36ecd623d7029.svg',
    hoverIconUrl: 'https://cn-exstatic-vivofs.iqoo.com/Br81IMbjh1IEtVmx/1753168466965/1ca7261b75b3f98ad30a3bb9e75c0623.svg',
    qrUrl: 'https://cn-exstatic-vivofs.iqoo.com/Br81IMbjh1IEtVmx/1753170074887/b9058819debe5413856d6fdbd5bf0c2a.png',
    qrHint: '公众号：vivo官方微信',
  },
  {
    id: 'soc-alipay',
    name: '支付宝生活号',
    iconUrl: 'https://cn-exstatic-vivofs.iqoo.com/Br81IMbjh1IEtVmx/1753168513519/80f0ddf69bc91b2eaa48c68ce844ba47.svg',
    hoverIconUrl: 'https://cn-exstatic-vivofs.iqoo.com/Br81IMbjh1IEtVmx/1753168506713/c10e2a4ddf225ad89dfd3a98281a8b1b.svg',
    qrUrl: 'https://cn-exstatic-vivofs.iqoo.com/Br81IMbjh1IEtVmx/1753170390786/44af493dca44df627a172115960e9172.png',
    qrHint: '生活号：vivo智能手机',
  },
  {
    id: 'soc-douyin',
    name: '抖音官方号',
    iconUrl: 'https://cn-exstatic-vivofs.iqoo.com/Br81IMbjh1IEtVmx/1753171697513/2059277e724680e2661c7ce68c1bc2ca.svg',
    hoverIconUrl: 'https://cn-exstatic-vivofs.iqoo.com/Br81IMbjh1IEtVmx/1753168546425/ad9894e3e3ec6746aa07efa4497e3a29.svg',
    qrUrl: 'https://cn-exstatic-vivofs.iqoo.com/Br81IMbjh1IEtVmx/1753170340574/1c13786bb0a06cfa9f341fac29f84266.png',
    qrHint: '抖音：vivo',
  },
  {
    id: 'soc-more',
    name: 'vivo官网社区',
    iconUrl: 'https://cn-exstatic-vivofs.iqoo.com/Br81IMbjh1IEtVmx/1753168592083/d5bc3fd998cf638828cc412a9ce54eec.svg',
    hoverIconUrl: 'https://cn-exstatic-vivofs.iqoo.com/Br81IMbjh1IEtVmx/1753168597265/ba724996379381b16120a35e118a7b66.svg',
  },
];

export const SEARCH_HOT_KEYWORDS = [
  'vivo S70系列',
  'X500 Pro Max',
  'vivo Pad6',
  'Y700 Pro Max',
  'iQOO Neo12',
  'vivo WATCH 6',
];

export const COPYRIGHT_LINKS = [
  '隐私政策',
  '用户协议',
  '资质主体',
  '粤B2-20150324',
  '粤ICP备14052990号-2',
  '粤公网安备44190002004246号',
];
