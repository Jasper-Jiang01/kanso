import { Box, Button, Column, Dialog, For, Image, Input, Row, Svg, Text, When, mount, view } from '@kanso/core';
import { VIVO_SVGS } from '../src/data/vivo-data.js';
import { byId, campaigns, groups, photo, yuan } from './catalog.js';
import { shop, lineTotal } from './store.js';
import './shop.css';

const paths = {
  search: '<circle cx="10.5" cy="10.5" r="7.5"/><path d="m16 16 5 5"/>',
  bag: '<path d="M4 7h16l1 14H3L4 7ZM8 9V6a4 4 0 0 1 8 0v3"/>',
  left: '<path d="m15 5-7 7 7 7"/>',
  right: '<path d="m9 5 7 7-7 7"/>',
  menu: '<path d="M3 8h18M3 16h18"/>',
  close: '<path d="m5 5 14 14m0-14L5 19"/>',
  check: '<path d="m4 12 5 5 11-11"/>',
  more: '<path d="M3 12h17m-7-7 7 7-7 7"/>',
  plus: '<path d="M5 12h14M12 5v14"/>',
  minus: '<path d="M5 12h14"/>',
};
function icon(name: keyof typeof paths) {
  return Svg(`<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name]}</svg>`);
}
function logo() {
  return Button().unstyled().class('brand').aria('label', 'vivo 首页')
    .click(() => { shop.slide = 0; shop.browse('推荐'); }).children(Svg(VIVO_SVGS.logo));
}
function nav() {
  return Row().as('nav').class('links').aria('label', '产品导航').children(
    Button('首页').unstyled().attr('data-active', () => String(shop.group === '推荐'))
      .click(() => shop.browse('推荐')),
    groups.slice(1).map(label => Button(label).unstyled()
      .attr('data-active', () => String(shop.group === label)).click(() => shop.browse(label))),
    Button('服务支持').unstyled().click(() => shop.show('service'))
  );
}
function header() {
  return Box().as('header').class('top').children(
    Row(logo(), nav(), Row(
      Button().unstyled().aria('label', '搜索产品').click(() => shop.show('search')).children(icon('search')),
      Button().unstyled().class('bag').aria('label', () => '购物袋，' + shop.count + ' 件')
        .click(() => shop.show('cart')).children(icon('bag'),
          When(() => shop.count > 0, () => Text(() => String(shop.count)).as('span').class('counter'))),
      Button().unstyled().class('menu').aria('label', '打开菜单').click(() => shop.show('menu')).children(icon('menu'))
    ).class('tools')).class('wrap bar')
  );
}
function hero() {
  let touch: [number, number] | undefined;
  return Box().as('section').class('hero').aria('label', '新品推荐')
    .attr('data-slide', () => String(shop.slide))
    .on('touchstart', e => {
      const pt = e.touches[0];
      touch = e.touches.length === 1 ? [pt.clientX, pt.clientY] : undefined;
    })
    .on('touchend', e => {
      if (!touch) return;
      const pt = e.changedTouches[0];
      const dx = pt.clientX - touch[0];
      if (Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(pt.clientY - touch[1])) shop.turn(dx < 0 ? 1 : -1);
      touch = undefined;
    })
    .children(
      Box().class('stage').children(
        Image(() => photo(shop.hero.file)).class('campaign').attr('fetchpriority', 'high')
          .alt(() => 'vivo ' + shop.hero.name + ' 产品展示'),
        Column(
          Row(Text(() => shop.hero.name).as('span'), Text(() => shop.hero.suffix).as('span').class('suffix'),
            When(() => shop.slide === 0, () => Text('ZEISS').class('zeiss').as('span'))
          ).as('h1').class('headline'),
          Text(() => shop.hero.slogan).class('slogan'),
          Row(
            Button('立即选购').unstyled().class('pill primary').click(() => shop.select(shop.hero.id, 'buy')),
            Button('了解更多').unstyled().class('pill ghost').click(() => shop.select(shop.hero.id))
          ).class('ctas')
        ).class('intro').aria('live', 'polite')
      ),
      Row(
        Row(Text(() => '0' + (shop.slide + 1)),
          Row(campaigns.map((slide, i) => Button().unstyled().aria('label', '切换到 ' + slide.name)
            .aria('pressed', () => String(shop.slide === i)).click(() => { shop.slide = i; }))).class('ticks'),
          Text('03')).class('index'),
        Row(
          Button().unstyled().aria('label', '上一张').click(() => shop.turn(-1)).children(icon('left')),
          Button().unstyled().aria('label', '下一张').click(() => shop.turn(1)).children(icon('right'))
        ).class('arrows')
      ).class('wrap controls')
    );
}
function catalog() {
  return Box().as('section').id('catalog').class('wrap catalog').children(
    Row(
      Text(() => shop.group === '推荐' ? '热门推荐' : shop.group).as('h2'),
      Button().unstyled().class('all').click(() => {
        if (shop.group === '全部产品') shop.group = '推荐';
        else shop.group = '全部产品';
      }).children(Text(() => shop.group === '全部产品' ? '收起产品' : '查看全部').as('span'), icon('more'))
    ).class('sectionTitle'),
    When(() => shop.group !== '推荐', () =>
      Row(groups.map(label => Button(label).unstyled().aria('pressed', () => String(shop.group === label))
        .click(() => { shop.group = label; }))).class('filters')),
    Box(For(() => shop.shown, 'id', p =>
      Button().unstyled().class('card').attr('data-sku', () => p.id).click(() => shop.select(p.id))
        .children(
          Box(Image(() => p.image).alt('').class('back'),
            When(() => !!p.front, () => Image(() => p.front).alt('').class('front'))).as('span').class('device'),
          Text(() => p.name).as('span').class('productName'),
          Text(() => p.caption).as('span').class('muted'),
          Text(() => yuan(p.price) + (p.options.length > 1 ? ' 起' : '')).as('span').class('price')
        )
    )).class('cards')
  );
}
function stories() {
  return Box().as('section').class('wrap stories').children(
    Text('探索更多').as('h2'),
    Row(['vivo-watch6', 'vivo-buds-clip'].map((id, i) =>
      Button().unstyled().class('story').click(() => shop.select(id)).children(
        Image(photo(i ? 'buds.jpg' : 'watch.jpg')).alt('').attr('loading', 'lazy'),
        Row(Text(byId(id).name).as('span'), icon('more')).as('span')
      )
    )).class('storiesRow')
  );
}
function heading(title: string) {
  return Row(Text(title).as('h2'),
    Button().unstyled().class('close').aria('label', '关闭').click(() => shop.show('')).children(icon('close'))
  ).class('sectionTitle');
}
function search() {
  return Column(
    heading('搜索产品'),
    Input().placeholder('搜索型号、系列或产品特点').aria('label', '搜索关键词').attr('autofocus', '')
      .value(() => shop.query).onInput(value => { shop.query = value; })
      .on('keydown', e => {
        if (e.key !== 'Enter' || e.isComposing || e.keyCode === 229) return;
        // A synchronous modal switch moves focus before the browser dispatches
        // Enter's default click. Do not activate the new dialog's close button.
        e.preventDefault();
        if (shop.matches[0]) shop.select(shop.matches[0].id);
      }),
    Text(() => shop.query.trim() ? `找到 ${shop.matches.length} 款产品` : '热门搜索').class('muted').aria('live', 'polite'),
    When(() => shop.matches.length === 0, () => Text('没有匹配的产品，试试「X500」或「耳机」')),
    For(() => shop.matches, 'id', p =>
      Button().unstyled().class('result').click(() => shop.select(p.id))
        .children(Image(() => p.image).alt(''), Text(() => p.name).as('span'), icon('right')))
  ).class('sheet search');
}
function product() {
  return Column(
    heading('选购产品'),
    Image(() => shop.current.image).alt(() => shop.current.name).class('packshot'),
    Text(() => shop.current.name).as('h3'),
    Text(() => shop.current.feature).class('description'),
    When(() => shop.panel === 'details', () =>
      Row(
        Button('去选购').unstyled().class('pill primary').click(() => shop.show('buy')),
        Text(() => yuan(shop.price) + (shop.current.options.length > 1 ? ' 起' : ''))
      ).class('purchase'),
    () => Column(
      Text('选择版本').class('muted'),
      Row(For(() => shop.current.options, 'label', (option, i) =>
        Button(() => option.label).unstyled().aria('pressed', () => String(shop.version === i()))
          .click(() => { shop.version = i(); })
      )).class('options'),
      Row(Button('加入购物袋').unstyled().class('pill primary').click(() => shop.add()),
        Text(() => yuan(shop.price)).aria('live', 'polite')).class('purchase')
    ))
  ).class('sheet');
}
function cart() {
  return Column(
    heading('购物袋'),
    When(() => shop.cart.length > 0, () =>
      Column(
        For(() => shop.cart, 'key', row =>
          Row(
            Image(() => byId(row.id).image).alt(''),
            Column(
              Text(() => byId(row.id).name).bold(),
              Text(() => byId(row.id).options[row.version].label).class('muted'),
              When(() => shop.panel === 'cart', () =>
                Row(
                  Button().unstyled().aria('label', '减少数量').click(() => shop.change(row.key, -1)).children(icon('minus')),
                  Text(() => String(row.qty)).class('quantity'),
                  Button().unstyled().aria('label', '增加数量').disabled(() => row.qty >= 999).click(() => shop.change(row.key, 1)).children(icon('plus'))
                ).class('stepper'),
              () => Text(() => '× ' + row.qty))
            ),
            Text(() => yuan(lineTotal(row))).class('subtotal')
          ).class('line')
        ),
        Row(Text(() => `共 ${shop.count} 件`), Text(() => '合计 ' + yuan(shop.total)).bold()).class('total').aria('live', 'polite'),
        When(() => shop.panel === 'cart', () =>
          Row(
            Button('继续选购').unstyled().class('pill ghost').click(() => shop.show('')),
            Button('去结算').unstyled().class('pill primary').click(() => shop.show('review'))
          ).class('ctas'),
        () => Column(
          Text('演示订单，不会付款或发货。').class('muted'),
          Row(Button('返回修改').unstyled().class('pill ghost').click(() => shop.show('cart')),
            Button('确认模拟下单').unstyled().class('pill primary').click(() => shop.finish())).class('ctas')
        ))
      ),
    () => Column(Text('购物袋还是空的').class('description'),
      Button('去逛逛').unstyled().class('pill primary').click(() => shop.browse('全部产品'))))
  ).class('sheet');
}
function overlays() {
  return [
    Dialog({ open: () => shop.panel === 'menu', ariaLabel: '菜单', onClose: () => shop.show(''),
      content: () => Column(heading('菜单'), nav()).class('sheet') }),
    Dialog({ open: () => shop.panel === 'search', ariaLabel: '搜索产品', onClose: () => shop.show(''), content: search }),
    Dialog({ open: () => shop.panel === 'buy' || shop.panel === 'details', ariaLabel: '选购产品',
      onClose: () => shop.show(''), content: product }),
    Dialog({ open: () => shop.panel === 'cart' || shop.panel === 'review', ariaLabel: '购物袋',
      onClose: () => shop.show(''), content: cart }),
    Dialog({ open: () => shop.panel === 'done', ariaLabel: '模拟下单完成', onClose: () => shop.show(''),
      content: () => Column(heading('模拟下单完成'), icon('check'),
        Text('本次体验已完成，未产生实际交易。').class('description'),
        Button('继续浏览').unstyled().class('pill primary').click(() => shop.show(''))).class('sheet') }),
    Dialog({ open: () => shop.panel === 'service', ariaLabel: '服务支持', onClose: () => shop.show(''),
      content: () => Column(heading('服务支持'),
        Text('如何找到合适的产品？').bold(), Text('点击搜索，输入系列、型号或「人像」「降噪」等关键词。').class('description'),
        Text('如何修改购物袋？').bold(), Text('使用加减按钮调整数量，数量减到零即可移除。购物袋保存在当前浏览器中。').class('description'),
        Text('可以真实下单吗？').bold(), Text('这是 Kanso 前端示例，仅模拟选购和结算。产品信息与价格仅供演示。').class('description')
      ).class('sheet') })
  ];
}
const App = view(shop, () => Column(header(), Box(hero(), catalog(), stories()).as('main'),
  Row(logo(), Text('Kanso 商城演示 · 非官方站点 · 商品与价格仅供体验'),
    Button('返回顶部 ↑').unstyled().click(() => window.scrollTo(0, 0))).as('footer').class('wrap footer'),
  overlays()).class('store'));

const dispose = mount(App, document.getElementById('app')!);
if (import.meta.hot) import.meta.hot.dispose(() => { dispose(); shop.dispose(); });
