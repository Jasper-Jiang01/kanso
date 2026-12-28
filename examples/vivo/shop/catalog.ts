/// <reference types="vite/client" />

// Snapshot of the demo catalog. Asset imports keep the entire flow usable offline.
const photos = import.meta.glob<string>('./media/*', { eager: true, query: '?url', import: 'default' });
export const photo = (name: string) => photos['./media/' + name];
export const groups = ['全部产品', 'X 系列', 'S 系列', 'Y 系列', '智能产品'] as const;
export type Group = typeof groups[number];

function item(id: string, name: string, group: Group, price: number, caption: string, feature: string) {
  const phone = group !== '智能产品';
  const options = phone
    ? [{ label: '12GB + 256GB', extra: 0 }, { label: '16GB + 512GB', extra: 500 }]
    : [{ label: '标准版', extra: 0 }];
  return { id, name, group, price, caption, feature, options,
    image: photo(id + '.png'), front: photo(id + '-front.png') };
}
export const products = [
  item('x500-pro-max', 'vivo X500 Pro Max', 'X 系列', 6499, '蔡司长焦影像旗舰', '把远处的细节拉近，用长焦记录舞台上的每一个瞬间。'),
  item('s70', 'vivo S70', 'S 系列', 2499, '4K 闪光原相机', '柔和补光与清透肤色，为夜晚的人像留住自然光影。'),
  item('vivo-watch6', 'vivo WATCH 6', '智能产品', 1099, '专业运动，轻盈随行', '从日常步行到户外跑步，在腕间查看运动记录。'),
  item('vivo-buds-clip', 'vivo Buds Clip', '智能产品', 499, '开放式耳夹耳机', '轻巧的耳夹设计，让音乐与周围的声音同时入耳。'),
  item('x500', 'vivo X500', 'X 系列', 4299, '轻薄直屏影像旗舰', '轻巧机身与灵活的拍摄视角，随时捕捉旅途见闻。'),
  item('x-fold6', 'vivo X Fold6', 'X 系列', 8999, '轻薄折叠旗舰', '展开大屏，一边查阅资料，一边整理灵感。'),
  item('x300-pro', 'vivo X300 Pro', 'X 系列', 5599, '蔡司 APO 超级长焦', '用长焦构图，在远景中发现富有层次的画面。'),
  item('s70-pro', 'vivo S70 旗舰版', 'S 系列', 3299, '影棚级柔光人像', '把柔光带到户外，逆光下也能拍出明亮人像。'),
  item('s50', 'vivo S50', 'S 系列', 2999, '灵动人像', '用自然的人像色彩，记录每一次相聚。'),
  item('y700-pro-max', 'vivo Y700 Pro Max', 'Y 系列', 1999, '大电池，长续航', '从早出门到晚归，轻松应对通勤、导航与影音娱乐。'),
  item('y600', 'vivo Y600', 'Y 系列', 1399, '高亮护眼屏', '明亮大屏，户外阅读和追剧都清晰舒适。'),
  item('vivo-pad6', 'vivo Pad6', '智能产品', 2999, '大屏创作平板', '浏览、速写、做笔记，在同一块大屏上切换自如。'),
  item('vivo-tws5-pro', 'vivo TWS 5 Pro', '智能产品', 799, '沉浸式降噪耳机', '让通勤途中的音乐和播客听得更清楚。'),
];
export const campaigns = [
  { name: 'X500', suffix: '系列', slogan: '蔡司影像，直出电影感', file: 'x500m.jpg', id: 'x500-pro-max' },
  { name: 'Pad6', suffix: '', slogan: '大屏之上，灵感无界', file: 'pad.jpg', id: 'vivo-pad6' },
  { name: 'Y700', suffix: '系列', slogan: '超长续航，尽兴出发', file: 'y700.jpg', id: 'y700-pro-max' },
];
export const byId = (id: string) => products.find(p => p.id === id)!;
export const yuan = (value: number) => '¥' + value.toLocaleString('zh-CN');
