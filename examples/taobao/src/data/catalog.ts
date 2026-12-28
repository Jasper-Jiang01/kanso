export interface ProductSku {
  label: string;
  deltaPrice: number;
}

export interface Product {
  id: number;
  title: string;
  subtitle: string;
  category: string;
  price: number;
  originPrice: number;
  salesText: string;
  salesNum: number;
  shop: string;
  city: string;
  isTmall: boolean;
  isSubsidy: boolean;
  freeShip: boolean;
  coverSvg: string;
  skus: ProductSku[];
}

export interface CategoryItem {
  id: string;
  name: string;
  sub: string;
  icon: string;
}

export interface PromoBanner {
  id: number;
  tag: string;
  title: string;
  subtitle: string;
  cta: string;
  bg: string;
  filterCat: string;
}

// Self-contained crisp SVG product cover generator (100% offline-proof, zero broken images)
function makeCover(bgA: string, bgB: string, badge: string, emojiTitle: string, accent: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 240">
    <defs>
      <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="${bgA}"/>
        <stop offset="100%" stop-color="${bgB}"/>
      </linearGradient>
    </defs>
    <rect width="320" height="240" fill="url(#g)"/>
    <circle cx="265" cy="48" r="68" fill="${accent}" fill-opacity="0.14"/>
    <circle cx="54" cy="200" r="52" fill="#ffffff" fill-opacity="0.22"/>
    <rect x="82" y="46" width="156" height="122" rx="22" fill="#ffffff" fill-opacity="0.88"/>
    <text x="160" y="118" font-size="44" text-anchor="middle" font-family="system-ui,sans-serif">${emojiTitle}</text>
    <rect x="16" y="16" width="88" height="24" rx="12" fill="${accent}"/>
    <text x="60" y="32" font-size="11" font-weight="700" fill="#ffffff" text-anchor="middle" font-family="system-ui,sans-serif">${badge}</text>
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export const CATEGORIES: CategoryItem[] = [
  { id: 'all', name: '全部精选', sub: '猜你喜欢 / 爆款', icon: '🔥' },
  { id: '数码科技', name: '数码科技', sub: '手机 / 耳机 / 相机', icon: '📱' },
  { id: '电脑办公', name: '电脑办公', sub: '机械键盘 / 显示器', icon: '💻' },
  { id: '潮流服饰', name: '潮流服饰', sub: '冲锋衣 / 羽绒 / 卫衣', icon: '🧥' },
  { id: '品质家电', name: '品质家电', sub: '咖啡机 / 吹风机', icon: '☕' },
  { id: '居家生活', name: '居家生活', sub: '人体工学椅 / 四件套', icon: '🪑' },
  { id: '美妆护肤', name: '美妆护肤', sub: '精华礼盒 / 香氛', icon: '✨' },
  { id: '美食生鲜', name: '美食生鲜', sub: '精品咖啡豆 / 坚果', icon: '🍒' },
  { id: '运动户外', name: '运动户外', sub: '碳板跑鞋 / 露营', icon: '🏃' },
  { id: '萌宠潮玩', name: '萌宠潮玩', sub: '冻干猫粮 / 手办', icon: '🐱' },
];

export const HOT_KEYWORDS: Array<{ word: string; hot?: boolean }> = [
  { word: 'iPhone 16 Pro', hot: true },
  { word: '客制化机械键盘', hot: true },
  { word: '三合一冲锋衣' },
  { word: '意式半自动咖啡机', hot: true },
  { word: '人体工学椅' },
  { word: '主动降噪耳机' },
  { word: '冻干全价猫粮' },
  { word: '4K 高刷显示器' },
];

export const PROMO_BANNERS: PromoBanner[] = [
  {
    id: 0,
    tag: '淘宝年货狂欢节 · 跨店满减',
    title: '每满 ¥300 立减 ¥40，上不封顶',
    subtitle: '叠加 88VIP 专享 ¥25 无门槛红包 · 顺丰包邮次日达',
    cta: '立即逛爆款会场 →',
    bg: 'linear-gradient(125deg, #ff5000 0%, #ff0036 58%, #b8004f 100%)',
    filterCat: 'all',
  },
  {
    id: 1,
    tag: '百亿补贴 · 官方直降',
    title: '硬核数码装备 至高直降 ¥1200',
    subtitle: '正品险护航 · 买贵必赔 · 全国联保极速发货',
    cta: '进入数码补贴专场 →',
    bg: 'linear-gradient(125deg, #0f172a 0%, #1d4ed8 55%, #0ea5e9 100%)',
    filterCat: '数码科技',
  },
  {
    id: 2,
    tag: '极客桌面 · 生产力焕新',
    title: '客制化外设 & 人体工学空间 85 折起',
    subtitle: '设计师与程序员桌面美学精选 · 30 天免费试坐',
    cta: '挑一套梦想桌搭 →',
    bg: 'linear-gradient(125deg, #134e4a 0%, #0f766e 52%, #10b981 100%)',
    filterCat: '电脑办公',
  },
];

export const PRODUCTS: Product[] = [
  {
    id: 101,
    title: '【百亿补贴】旗舰 Pro Max 5G 智能手机 原色钛金属 超视网膜屏',
    subtitle: '官方国行正品 · 顺丰次日达 · 支持 12 期免息',
    category: '数码科技',
    price: 7899,
    originPrice: 8999,
    salesText: '已售 3万+',
    salesNum: 32000,
    shop: '官方数码旗舰店',
    city: '上海',
    isTmall: true,
    isSubsidy: true,
    freeShip: true,
    coverSvg: makeCover('#eef2ff', '#dbeafe', '百亿补贴', '📱', '#ff0036'),
    skus: [
      { label: '原色钛金属 · 256GB', deltaPrice: 0 },
      { label: '沙漠色钛金属 · 512GB', deltaPrice: 1100 },
      { label: '白色钛金属 · 1TB', deltaPrice: 2400 },
    ],
  },
  {
    id: 102,
    title: '铝坨坨 75% 客制化无线三模机械键盘 Gasket 结构 HIFI 麻将音',
    subtitle: '全 CNC 阳极氧化铝合金 · 热插拔轴座 · 超长续航 8000mAh',
    category: '电脑办公',
    price: 499,
    originPrice: 699,
    salesText: '已售 1.8万+',
    salesNum: 18500,
    shop: '极客外设造物局',
    city: '深圳',
    isTmall: true,
    isSubsidy: false,
    freeShip: true,
    coverSvg: makeCover('#f1f5f9', '#e2e8f0', '天猫热销', '⌨️', '#ff5000'),
    skus: [
      { label: '阳极银 · 冰川线性轴', deltaPrice: 0 },
      { label: '星耀黑 · 提前段落轴', deltaPrice: 40 },
      { label: '复古白 · 静音水蜜桃轴', deltaPrice: 30 },
    ],
  },
  {
    id: 103,
    title: '户外风暴级三合一硬壳冲锋衣男女同款 防水透湿压胶抓绒内胆',
    subtitle: '暴雨级 15000mm 防水指数 · YKK 双开拉链 · 城市通勤山系',
    category: '潮流服饰',
    price: 368,
    originPrice: 599,
    salesText: '已售 5万+',
    salesNum: 51200,
    shop: '山野机能服饰旗舰店',
    city: '杭州',
    isTmall: true,
    isSubsidy: true,
    freeShip: true,
    coverSvg: makeCover('#ecfdf5', '#d1fae5', '山系爆款', '🧥', '#059669'),
    skus: [
      { label: '旷野松绿 · L 码', deltaPrice: 0 },
      { label: '曜石幻黑 · XL 码', deltaPrice: 0 },
      { label: '冰川灰白 · M 码', deltaPrice: 0 },
    ],
  },
  {
    id: 104,
    title: '意式半自动双加热块家用咖啡机 20Bar 高压萃取 独立蒸汽打奶泡',
    subtitle: 'PID 精准控温 · 58mm 商用级冲煮头 · 送胡桃木压粉锤套装',
    category: '品质家电',
    price: 1580,
    originPrice: 2199,
    salesText: '已售 9000+',
    salesNum: 9400,
    shop: '欧陆厨房电器专营',
    city: '佛山',
    isTmall: true,
    isSubsidy: true,
    freeShip: true,
    coverSvg: makeCover('#fff7ed', '#ffedd5', '咖啡馆级', '☕', '#ea580c'),
    skus: [
      { label: '奶油白 · 标准套装', deltaPrice: 0 },
      { label: '拉丝不锈钢 · 含定量磨豆机', deltaPrice: 520 },
    ],
  },
  {
    id: 105,
    title: '旗舰双背分区护腰人体工学椅 4D 联动扶手 全网布透气久坐办公椅',
    subtitle: '自适应追腰系统 · 138° 后仰午休带脚踏 · 5 年质保上门',
    category: '居家生活',
    price: 1199,
    originPrice: 1699,
    salesText: '已售 2.4万+',
    salesNum: 24300,
    shop: '久坐实验室家居馆',
    city: '安吉',
    isTmall: true,
    isSubsidy: false,
    freeShip: true,
    coverSvg: makeCover('#f5f3ff', '#ede9fe', '久坐神器', '🪑', '#7c3aed'),
    skus: [
      { label: '深空灰高弹网布 · 无脚踏', deltaPrice: 0 },
      { label: '深空灰高弹网布 · 隐藏伸缩脚踏', deltaPrice: 150 },
    ],
  },
  {
    id: 106,
    title: '旗舰头戴式空间音频主动降噪蓝牙耳机 40 小时续航 无损双设备连接',
    subtitle: '-48dB 宽频深海降噪 · 小羊皮蛋白耳罩 · 佩戴感应秒切',
    category: '数码科技',
    price: 1299,
    originPrice: 1799,
    salesText: '已售 1.6万+',
    salesNum: 16800,
    shop: '声学先锋官方旗舰店',
    city: '广州',
    isTmall: true,
    isSubsidy: true,
    freeShip: true,
    coverSvg: makeCover('#eff6ff', '#dbeafe', '百亿补贴', '🎧', '#2563eb'),
    skus: [
      { label: '铂金星光银', deltaPrice: 0 },
      { label: '午夜极客黑', deltaPrice: 0 },
    ],
  },
  {
    id: 107,
    title: '27 英寸 4K 160Hz MiniLED 专业设计师电竞显示器 Type-C 90W 反向快充',
    subtitle: '1152 分区控光 · HDR1000 · 出厂逐台校色 ΔE<1',
    category: '电脑办公',
    price: 2299,
    originPrice: 2999,
    salesText: '已售 7500+',
    salesNum: 7520,
    shop: '视界光学显示旗舰店',
    city: '苏州',
    isTmall: true,
    isSubsidy: true,
    freeShip: true,
    coverSvg: makeCover('#ecfeff', '#cffafe', 'MiniLED', '🖥️', '#0284c7'),
    skus: [
      { label: '27寸 4K 160Hz · 升降旋转底座', deltaPrice: 0 },
      { label: '32寸 4K 144Hz · 机械悬臂套装', deltaPrice: 600 },
    ],
  },
  {
    id: 108,
    title: '修护抗皱精华水乳护肤礼盒 玻色因紧致面霜套装 节日限定包装',
    subtitle: '顺丰冷链礼盒直发 · 赠同款旅行装 4 件套 · 过敏包退',
    category: '美妆护肤',
    price: 560,
    originPrice: 780,
    salesText: '已售 4.1万+',
    salesNum: 41000,
    shop: '肌源美学官方旗舰店',
    city: '上海',
    isTmall: true,
    isSubsidy: false,
    freeShip: true,
    coverSvg: makeCover('#fdf2f8', '#fce7f3', '限定礼盒', '✨', '#db2777'),
    skus: [
      { label: '经典滋润版礼盒', deltaPrice: 0 },
      { label: '轻盈清爽版礼盒', deltaPrice: 0 },
    ],
  },
  {
    id: 109,
    title: '云南高海拔水洗瑰夏拼配精品意式咖啡豆 500g 新鲜烘焙可代磨粉',
    subtitle: '下单后 48 小时内新鲜烘焙 · 柑橘茉莉花香巧克力尾韵',
    category: '美食生鲜',
    price: 79,
    originPrice: 118,
    salesText: '已售 6万+',
    salesNum: 63000,
    shop: '山谷寻豆师烘焙工坊',
    city: '昆明',
    isTmall: false,
    isSubsidy: false,
    freeShip: true,
    coverSvg: makeCover('#fef3c7', '#fde68a', '新鲜现烘', '🫘', '#b45309'),
    skus: [
      { label: '中深烘 · 原豆不磨 500g', deltaPrice: 0 },
      { label: '中浅烘 · 意式细粉 500g', deltaPrice: 0 },
      { label: '双袋囤货装 1000g', deltaPrice: 68 },
    ],
  },
  {
    id: 110,
    title: '全掌碳板马拉松竞速跑步鞋 超临界氮气发泡中底 轻量透气防滑',
    subtitle: '单只仅重 188g · 湿滑路面止滑大底 · 破三精英跑者实测',
    category: '运动户外',
    price: 459,
    originPrice: 699,
    salesText: '已售 1.3万+',
    salesNum: 13200,
    shop: '疾风运动科技旗舰店',
    city: '厦门',
    isTmall: true,
    isSubsidy: true,
    freeShip: true,
    coverSvg: makeCover('#fef2f2', '#fee2e2', '全掌碳板', '👟', '#ef4444'),
    skus: [
      { label: '荧光竞速橙 · 42 码', deltaPrice: 0 },
      { label: '极光薄荷绿 · 41 码', deltaPrice: 0 },
      { label: '荧光竞速橙 · 43 码', deltaPrice: 0 },
    ],
  },
  {
    id: 111,
    title: '无谷鲜肉冻干双拼全价成猫幼猫粮 5kg 高蛋白美毛呵护肠胃',
    subtitle: '82% 鲜鸡肉生骨肉配方 · 0 诱食剂批次质检公开',
    category: '萌宠潮玩',
    price: 218,
    originPrice: 298,
    salesText: '已售 8.5万+',
    salesNum: 85400,
    shop: '喵星营养研究所',
    city: '青岛',
    isTmall: true,
    isSubsidy: false,
    freeShip: true,
    coverSvg: makeCover('#fffbeb', '#fef3c7', '鲜肉无谷', '🐱', '#d97706'),
    skus: [
      { label: '鲜鸡肉乳鸽配方 · 5kg', deltaPrice: 0 },
      { label: '深海三文鱼美毛配方 · 5kg', deltaPrice: 20 },
    ],
  },
  {
    id: 112,
    title: '高速负离子恒温吹风机 11 万转无刷电机 低噪速干护发礼盒装',
    subtitle: '每秒 100 次智能温控不伤发 · 磁吸风嘴 · 轻巧便携',
    category: '品质家电',
    price: 299,
    originPrice: 499,
    salesText: '已售 3.9万+',
    salesNum: 39100,
    shop: '个护黑科技严选店',
    city: '宁波',
    isTmall: false,
    isSubsidy: true,
    freeShip: true,
    coverSvg: makeCover('#fae8ff', '#f3e8ff', '百亿补贴', '💨', '#9333ea'),
    skus: [
      { label: '云母珍珠白', deltaPrice: 0 },
      { label: '落日玫瑰金 · 礼盒版', deltaPrice: 40 },
    ],
  },
];
