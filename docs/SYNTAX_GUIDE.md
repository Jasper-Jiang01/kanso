# 跟 Kanso 老师学 Kanso：从零写出“像说话一样”的前端代码

> **Kanso 老师寄语**：
> 同学你好！欢迎来到 Kanso（简素）公开课。
> 如果你以前写过 React、Vue 或 Angular，你一定习惯了左手写 `<div>` 尖括号套娃，右手切过去写 `.css` 类名，中间还要时刻提防 `useEffect` 死循环、闭包过期和浅拷贝漏写。
>
> 今天这堂课，老师请你**先把以前被框架折磨出来的“防御性肌肉记忆”彻底放下**。
> 在 Kanso 里，**只有纯粹的 `.ts` 文件**——没有 JSX，没有 HTML 模板，没有 CSS 文件。我们的目标只有一个：**像写 Python 一样，把人脑里的想法用最直白、最像说话的代码写出来，剩下的脏活累活全交给 Rust 编译器去“蒸发”掉。**

---

## 目录

- [开篇心法：三句口诀看懂 Kanso 全貌](#开篇心法三句口诀看懂-kanso-全貌)
- [第一课：空间排版语法 —— 告别 `<div>` 套娃，用积木搭界面](#第一课空间排版语法--告别-div-套娃用积木搭界面)
- [第二课：“说话式”样式语法 —— 不写 `.css` 文件，怎么调出高级感？](#第二课说话式样式语法--不写-css-文件怎么调出高级感)
- [第三课：状态与业务逻辑（`model`）—— 像写 Python 对象一样清爽](#第三课状态与业务逻辑model--像写-python-对象一样清爽)
- [第四课：视图绑定、条件与循环 —— 编译期“自动响应式”的魔法](#第四课视图绑定条件与循环--编译期自动响应式的魔法)
- [第五课：表单输入、事件交互、校验与零踩坑拖拽](#第五课表单输入事件交互校验与零踩坑拖拽)
- [第六课：组件拆分、私有局部状态与零 `<Provider>` 跨层传值](#第六课组件拆分私有局部状态与零-provider-跨层传值)
- [第七课：开箱即用 —— `@kanso/ui` 官方组件库与 `.use()` 万能生态桥](#第七课开箱即用--kansoui-官方组件库与-use-万能生态桥)
- [第八课：多页路由、DevTools 源码拾取与无浏览器 `0ms` 单测](#第八课多页路由devtools-源码拾取与无浏览器-0ms-单测)
- [课后小抄：React / Vue 老手转 Kanso 一表通 & 五大新手错题本](#课后小抄react--vue-老手转-kanso-一表通--五大新手错题本)

---

## 开篇心法：三句口诀看懂 Kanso 全貌

正式敲代码前，先记住老师给你的 **三句核心口诀**：

1. **状态在外面（`model`）**：业务数据、计算属性和修改方法，全部独立写在界面外面。它不认识 DOM，随时可以在 Node 终端里 `0ms` 跑测试。
2. **界面跑一次（`view`）**：Kanso 的界面函数**从头到尾只执行一次**！它不是“每次状态变了就重跑一遍函数生成虚拟 DOM”，而是“在启动时把信号精准焊接到真实的 DOM 格子上”。从此哪个数变了，浏览器只去改那一个格子（$O(1)$）。
3. **布局像说话（主语 + 形容词/动词链）**：竖着排叫 `Column`，横着排叫 `Row`，满足条件叫 `When`，循环列表叫 `For`；想要卡片质感就点 `.card()`，想变胶囊圆角就点 `.pill()`，想点一下触发动作就点 `.click(...)`。

```mermaid
flowchart LR
  subgraph Legacy["传统虚拟 DOM 框架（每次状态变更）"]
    S1["状态改变"] --> R1["重跑整棵组件函数"] --> V1["生成新 VDOM 树并 Diff"] --> D1["更新真实 DOM"]
  end

  subgraph Kanso["Kanso 架构（界面函数全局只跑 1 次）"]
    M["独立状态图 model()"] -->|"信号精准直连 O(1)"| DOM["真实持久 DOM 节点"]
    V["view() 一次性挂载"] -.->|"构建期已由 Rust Oxc 蒸发为 &lt;template&gt;"| DOM
  end
```

下面来看看最最小可运行的 Kanso 程序长什么样（全程只有一个 `main.ts`）：

```ts
import { Badge, Button, Column, Row, Spacer, Text, model, mount, view } from '@kanso/core';

// 1. 定义状态与逻辑
const Counter = model({
  count: 0,
  get doubled() {
    return this.count * 2;
  },
  add() {
    this.count++;
  },
});

// 2. 定义界面投影（全局只执行一次！）
const App = view(Counter, (m) =>
  Column(
    { gap: 12, pad: 20 },
    Row(
      Text('我的第一个 Kanso 应用').heading(2),
      Spacer(),
      Badge(`双倍值：${m.doubled}`).pill().primary()
    ).middle(),
    Text(`当前计数：${m.count}`).font(18).bold(),
    Button('点我 +1').primary().click(m.add)
  ).card().maxWidth(400).center()
);

// 3. 挂载上屏
mount(App, document.getElementById('app')!);
```

是不是一眼就能顺着读下来？完全不需要猜任何特殊符号！接下来我们一课一课拆解。

---

## 第一课：空间排版语法 —— 告别 `<div>` 套娃，用积木搭界面

以前写 HTML，不管干什么先敲十个 `<div>`，再去 CSS 里写 `display: flex; flex-direction: column; justify-content: space-between; align-items: center`。
在 Kanso 里，**容器本身就表达了空间方向**。

### 1.1 五大空间容器 + 两个排版小助手

| 原语 | 大白话含义 | 对应底层行为 |
| :--- | :--- | :--- |
| `Column(配置?, ...子元素)` | **竖着排**（从上到下） | `display: flex; flex-direction: column` |
| `Row(配置?, ...子元素)` | **横着排**（从左到右） | `display: flex; flex-direction: row` |
| `Grid({ cols: 3, gap: 16 }, ...子元素)` | **网格排**（几列等分或自定义列宽） | `display: grid; grid-template-columns: repeat(3, ...)` |
| `Stack(...子元素)` | **叠着放**（像图层一样叠在同一格，做角标/遮罩超好用） | `display: grid` + 子元素同处 `1 / 1` 网格区 |
| `Box(...子元素)` | **普通自由盒子** | 干净的块级容器 |
| `Spacer()` | **弹性弹簧**（放在 `Row` 或 `Column` 中间，把两边顶开） | `flex-grow: 1` |
| `Divider()` | **分割线** | 1px 主题色水平分割线 `<hr>` |

### 1.2 传子元素的两种姿势

**姿势 A（老师最推荐：Python 式直接平铺传参）**
第一个参数如果是 `{ gap, pad, align, justify, wrap, cols }` 配置对象就作布局参数；如果不需要配置，**直接塞子元素**即可：

```ts
// 带间距配置：竖排间距 12px，内边距 16px
Column(
  { gap: 12, pad: 16 },
  // 不带配置直接塞子元素 + Spacer 把左右顶开！
  Row(
    Text('商品总价').bold(),
    Spacer(),
    Text('¥299.00').primary().bold()
  ).middle(),
  Divider(),
  Button('立即结算').primary().fullWidth()
).card()
```

**姿势 B（先写修饰链，最后 `.children(...)` 收尾）**
当外层盒子的修饰词比较多、你想先把盒子外观描述完再塞子元素时，两种写法完全等价：

```ts
Column({ gap: 12 })
  .card()
  .pad(16)
  .maxWidth(480)
  .children(
    Text('标题').heading(2),
    Text('正文内容').muted()
  )
```

### 1.3 常用空间对齐与尺寸口语词

不用背冗长的 Flex 属性名，记住这几个最顺口的词：

- `.between()`：**两端对齐 + 垂直居中**（做顶部导航栏、列表左右排布的王牌修饰词！）
- `.middle()`：**交叉轴居中**（在 `Row` 上就是垂直居中，在 `Column` 上就是水平居中）
- `.center()`：**水平块级居中**（等价于 `margin-left: auto; margin-right: auto`，常配合 `.maxWidth(1200)` 做页面主容器）
- `.grow()`：占满剩余弹性空间（`flex: 1`）；`.shrink(0)`：禁止被挤压变形
- `.width(240)` / `.height(48)` / `.size(36)`（宽高同时设为 `36px`，做头像/图标超方便）
- `.fullWidth()` / `.fullHeight()`：宽高占满 `100%`
- `.pad(16)` / `.padX(12)`（左右内边距）/ `.padY(8)`（上下内边距）/ `.gap(10)`
- `.scrollY()` + `.maxHeight(320)`：超出高度自动出现纵向滚动条
- `.sticky(0)`：吸顶固定（`position: sticky; top: 0`）

### 1.4 基础内容原语与语义化标签 `.as()`

- `Text('文本')`：默认渲染 `<p>`，加 `.heading(1 | 2 | 3)` 自动变成语义化 `<h1> / <h2> / <h3>`
- `Badge('标签')`：内联胶囊/徽标 `<span>`
- `Button('按钮文字')`：默认自带 `type="button"`（再也不会放在表单里不小心触发刷新页面了！）
- `Image(图片地址).alt('说明').width(120).radius(8)`
- `.as('nav' | 'header' | 'main' | 'section' | 'footer' | 'a' | 'canvas')`：任何容器或原语都可以用 `.as(...)` 切换底层真实 HTML 标签，兼顾 SEO 与无障碍语义。

---

## 第二课：“说话式”样式语法 —— 不写 `.css` 文件，怎么调出高级感？

很多同学刚来会问：*“老师，没有 `.css` 文件，难道是在写内联 `style="..."` 吗？那伪类 `:hover`、媒体查询 `@media`、动画 `@keyframes` 怎么办？”*

**千万别误会！** Kanso **不是运行时内联样式**。你在 `.ts` 里链式点出来的静态样式，在 `vite build` 时会被 `@kanso/compiler` **全部提取成去重的原子 CSS 样式表**（生产环境还会自动压缩成 `_k0`、`_k1` 这样的极短哈希类名）！

Kanso 的样式分为**三层渐进体系**：

### 第 1 层（解决 85% 日常开发）：口语化视觉修饰词

```ts
Row(
  Badge('限时特惠').pill().danger(),           // 胶囊圆角 + 危险红强调
  Text('¥199').font(22).bold().mono().tabular(), // 22号粗体等宽数字（跳动不抖动）
  Text('¥399').font(13).muted().strike()         // 弱化灰色 + 原价删除线
)
  .card()                                        // 卡片表面（背景色 + 细边框 + 圆角）
  .pad(16)
  .shadow('0 8px 24px rgba(0,0,0,0.08)')
```

常用视觉形容词速记：
- **表面层级**：`.card()`（标准卡片）、`.panel()`（内嵌面板）、`.surface('subtle' | 'elevated')`
- **圆角与边框**：`.pill()`（全圆角胶囊 `9999px`）、`.radius(10)`、`.border()`（默认主题边框，也可传 `'1px dashed #6366f1'`）
- **语义色彩**（在 `Text/Badge` 上改文字/徽标色调，在 `Button` 上自动切换按钮变体！）：
  - `.primary()`（主品牌色）
  - `.secondary()`（次要按钮）
  - `.ghost()`（透明幽灵按钮）
  - `.success()`（成功绿）
  - `.danger()`（警示红）
  - `.muted()`（次要说明灰）
- **自定义颜色**：`.bg('#0f172a')`、`.color('#f8fafc')`、`.opacity(0.85)`
- **文字排版**：`.font(14)`、`.bold()`、`.mono()`（代码/数字等宽字体）、`.tabular()`（表格对齐数字）、`.strike()`（删除线）、`.underline()`（下划线）、`.clamp(2)`（最多显示 2 行，超出自动 `...` 截断）、`.pointer()`（鼠标变小手）

### 第 2 层（解决 10% 交互与多端适配）：伪类、暗黑主题、响应式、容器查询与关键帧

全部在纯 TypeScript 里享有代码补全，编译期 100% 生成原生 CSS 规则：

```ts
import { Column, Grid, Text, keyframes, toggleTheme } from '@kanso/core';

// 1. 纯 TS 定义 @keyframes 动画（自动去重注入）
const floatUp = keyframes('floatUp', {
  from: { opacity: 0, translateY: 6 },
  to: { opacity: 1, translateY: 0 },
});

// 2. 悬停伪类 + 暗黑模式专属配色 + 动画
const FeatureCard = (title: string) =>
  Column({ gap: 8, pad: 16 }, Text(title).bold())
    .card()
    .animate(`${floatUp} 240ms ease-out`)
    .hover({ translateY: -2, borderColor: 'var(--k-primary)' })
    .dark({ bg: '#0f172a', fg: '#e2e8f0', borderColor: '#334155' });

// 3. 视口响应式断点（sm: 640px, md: 768px, lg: 1024px）
const ResponsiveGrid = () =>
  Grid({ cols: 1, gap: 12 }, FeatureCard('A'), FeatureCard('B'), FeatureCard('C'))
    .md({ cols: 2, gap: 16 })
    .lg({ cols: 3, gap: 20 });

// 4. 组件级 CSS 容器查询（不管放在侧边栏还是主内容区，按父容器自身宽度自适应！）
const AdaptiveWidget = () =>
  Column(
    Grid({ cols: 1, gap: 8 }, Text('左栏'), Text('右栏'))
      .cq(420, { cols: 2, gap: 16 }) // 当外层容器宽度 >= 420px 时自动变 2 列！
  ).container();
```

> **主题切换小贴士**：调用 `@kanso/core` 的 `toggleTheme()` 或 `setTheme('dark' | 'light')` 即可一键切换全局明暗主题；还可用 `defineTheme({ light: { primary: '#ff5000' }, dark: { ... } })` 定制品牌设计令牌。

### 第 3 层（解决最后 5% 特殊样式）：万能强类型逃生舱 `.css({...})`

遇到绝对定位、毛玻璃滤镜、复杂渐变或 CSS 自定义变量怎么办？直接点 `.css({...})`！
- **写死的值**（如 `backdropFilter: 'blur(12px)'`）：编译期自动变成原子 CSS 类；
- **读模型状态的值**（如 `top: m.offsetY`）：编译期自动变成 $O(1)$ 动态样式绑定！

```ts
Box(Text('悬浮毛玻璃通知'))
  .padX(16)
  .padY(10)
  .pill()
  .css({
    position: 'fixed',
    right: 24,
    bottom: m.toastOffset, // 动态信号值，自动精准更新 style.bottom！
    backdropFilter: 'blur(12px)',
    zIndex: 100,
    '--accent-glow': 'rgba(99, 102, 241, 0.35)',
  })
```

> **Kanso 老师敲黑板**：
> 像 `.pad(16)`、`.gap(12)`、`.width(200)` 这类空间修饰词是专门设计给**静态常量**做构建期蒸发的（如果你把 `m.dynamicWidth` 传给 `.width(...)`，编译器会贴心地给你发一条黄牌警告）。凡是需要跟着状态实时跳动的几何属性，统一放进 `.css({ width: m.dynamicWidth })`，既清晰又零歧义！

---

## 第三课：状态与业务逻辑（`model`）—— 像写 Python 对象一样清爽

在 Kanso 里，所有状态都用 `model({ ... })` 定义。你只需要记住对象的三种成员：

### 3.1 普通字段、原生 `get` 派生属性、普通方法

```ts
import { model } from '@kanso/core';

export const CartStore = model({
  // ① 普通字段 -> 自动变成响应式信号（包括深层嵌套的对象和数组！）
  coupon: 20,
  vip: true,
  items: [
    { id: 1, name: '机械键盘', price: 399, qty: 1, checked: true },
    { id: 2, name: '人体工学椅', price: 1299, qty: 1, checked: true },
  ],

  // ② 原生 get 属性 -> 自动变成惰性缓存的计算信号（Derived Signal）
  //    不怕顺序颠倒！payable 写在 checkedTotal 前面也能放心调 this.checkedTotal！
  get payable(): number {
    if (this.checkedTotal === 0) return 0;
    const vipOff = this.vip ? 30 : 0;
    return Math.max(0, this.checkedTotal - this.coupon - vipOff);
  },

  get checkedTotal(): number {
    return this.items
      .filter((it) => it.checked)
      .reduce((sum, it) => sum + it.price * it.qty, 0);
  },

  // ③ 普通方法 -> 自动绑定 this + 自动合并批处理（batch）！
  addItem(name: string, price: number) {
    // 看好了！直接 .push()！不用写 this.items = [...this.items, newItem]！
    this.items.push({ id: Date.now(), name, price, qty: 1, checked: true });
  },

  toggleItem(id: number) {
    // 直接改深层属性！Kanso 的惰性深层代理会精准唤醒读过 checked 的那个 DOM 节点！
    const target = this.items.find((it) => it.id === id);
    if (target) target.checked = !target.checked;
  },

  changeQty(id: number, delta: number) {
    const target = this.items.find((it) => it.id === id);
    if (target) target.qty = Math.max(1, target.qty + delta);
  },
});
```

老师带你体会一下上面这段代码有多爽：
1. **深层直接修改（Deep Direct Mutation）**：`this.items.push(...)`、`target.checked = !target.checked` 直接生效，再也不用写三层大括号展开拷贝；
2. **`this` 永远不丢**：在界面里写 `Button('添加').click(() => m.addItem('鼠标', 199))` 或无参方法直接写 `Button('清空').click(m.clear)`，完全不用 `.bind(this)`；
3. **惰性缓存计算**：如果没人读 `m.payable`，它一次都不会算；就算一秒钟读 100 次，只要勾选商品和价格没变，它直接返回上次缓存的结果。

### 3.2 `model` 链式三大神器：持久化 `.persist`、校验 `.validate`、防竞态请求 `.resource`

#### 神器 1：一行自动同步本地存储 `.persist()`
```ts
export const UserPrefs = model({
  sidebarCollapsed: false,
  recentKeywords: [] as string[],
  tempSearchInput: '', // 临时输入不想存进 localStorage
}).persist('my-app-prefs-v1', {
  pick: ['sidebarCollapsed', 'recentKeywords'], // 可选：只持久化指定字段
});
```
页面刷新自动恢复数据，状态一改自动落盘，SSR 服务端渲染时还会自动跳过防止报错。

#### 神器 2：防竞态异步请求状态机 `.resource()`（彻底干掉 `useEffect` 拉接口！）
做搜索框联想时，用户快速敲下 `k` -> `ka` -> `kanso`，如果第一次 `k` 的慢请求最后才回来，传统写法就会把最终结果覆盖错（竞态 Bug）。
在 Kanso 里，`.resource()` 内置了 `AbortSignal`，参数一变**自动中断上一次没跑完的旧请求**：

```ts
export const DocSearch = model({
  keyword: 'kanso',
  setKeyword(v: string) {
    this.keyword = v;
  },
}).resource(
  'articles',               // 挂载到模型上的资源属性名：m.articles
  (s) => s.keyword,         // 监听哪个信号变化（支持返回对象或元组）
  async (kw, { signal }) => {
    // 把内置的 signal 直接传给 fetch，旧请求自动取消！
    const res = await fetch(`/api/articles?q=${encodeURIComponent(kw)}`, { signal });
    if (!res.ok) throw new Error(`请求失败：${res.status}`);
    return res.json() as Promise<Array<{ id: string; title: string }>>;
  }
);
// 在任何地方还可以手动调用 DocSearch.articles.refetch() 刷新数据！
```

---

## 第四课：视图绑定、条件与循环 —— 编译期“自动响应式”的魔法

### 4.1 为什么 Kanso 不用满屏写 `() => m.count`？

在 Vite 项目中（启用了 `@kanso/vite-plugin`），编译器看到你在动态槽位里读了模型参数 `m` 或列表项 `item`，**会自动在编译期帮你包上信号追踪函数**：

```ts
export const ProfileCard = view(UserStore, (m) =>
  Column(
    { gap: 8, pad: 16 },
    // 下面这些直接按自然说话写，编译器全部自动转为 O(1) 响应式绑定！
    Text(`你好，${m.nickname}！`).heading(2),
    Badge(m.online ? '在线' : '离线').tone(m.online ? 'success' : 'muted'),
    Button('保存资料').primary().disabled(m.isSaving).click(m.save)
  ).card()
);
```

> **老师补充说明**：如果你在不走编译器的纯运行时脚本里手写 Kanso，也可以显式写成 `Text(() => \`你好，${m.nickname}！\`)`——编译态和纯运行态 100% 兼容！

### 4.2 条件渲染：`When`（二选一）与 `Match`（异步三态）

**日常判断一律用 `When(条件, 成立时界面, 不成立时界面?)`**：

```ts
// 单分支：是会员才显示金色徽标
When(m.isVip, Badge('尊享 VIP').primary())

// 双分支：有数据显示列表，没数据显示空状态
When(
  m.items.length > 0,
  Text(`共找到 ${m.items.length} 条记录`),
  Text('空空如也，快去创建第一条吧～').muted()
)
```

**对接 `.resource()` 异步接口时用 `Match(资源, { loading, error, ready })`**：

```ts
Match(DocSearch.articles, {
  loading: () => Badge('正在检索文档...').muted(),
  error: (err) => Row(
    Text(`加载出错：${err.message}`).danger(),
    Button('重试').ghost().click(() => DocSearch.articles.refetch())
  ).middle(),
  ready: (list) => For(list, (art) => Text(art.title).bold()),
})
```

### 4.3 列表循环：`For`（自带行级靶向更新与 LIS 复用）

```ts
// 1. 对象里有 id 或 key 字段时，连主键都不用传！
For(m.items, (item, index) =>
  Row(
    Text(`#${index() + 1}`).mono().muted(),
    // 直接读 item.name、item.price！某一行改价时，不会牵连其他 999 行！
    Text(item.name).bold(),
    Spacer(),
    Text(`¥${item.price}`).primary().mono()
  ).panel().pad(10).middle()
)

// 2. 如果对象主键不叫 id/key（比如叫 code），第二个参数直接传字段名字符串即可：
For(m.currencies, 'code', (cur) => Text(`${cur.code}: ${cur.rate}`))
```

---

## 第五课：表单输入、事件交互、校验与零踩坑拖拽

### 5.1 受控输入（天生保护中文拼音输入法 IME！）

以前写受控 `<input>` 时，中文用户敲拼音 `zhong` 还没按空格选词，外部信号一刷新就把拼音打断了。Kanso 的 `.onInput` 在底层原生做好了 `compositionstart / compositionend` 保护：

```ts
import { Checkbox, Column, Form, Input, Option, Select, Textarea } from '@kanso/core';

Column(
  { gap: 10 },
  // 1. 文本输入框（.autofocus() 挂载后自动聚焦）
  Input()
    .placeholder('请输入任务标题...')
    .value(m.title)
    .autofocus()
    .onInput((val) => m.setTitle(val))
    .onKeyDown((e) => {
      if (e.key === 'Enter') m.submit();
    }),

  // 2. 多行文本框
  Textarea().rows(4).placeholder('补充详细描述...').value(m.desc).onInput(m.setDesc),

  // 3. 下拉选择框（动态 Option 也会确保先挂载完选项再精准选中 value！）
  Select()
    .value(m.priority)
    .onChange((val) => m.setPriority(val))
    .children(
      Option('low', '🟢 低优先级'),
      Option('medium', '🟡 中优先级'),
      Option('high', '🔴 高优先级')
    ),

  // 4. 复选框
  Checkbox().checked(m.accepted).onChange((_val, checked) => m.setAccepted(checked))
)
```

如果你喜欢非受控原生表单一次性提交，`Form` 原语会自动帮你阻止页面刷新并打包好 `FormData`：

```ts
Form(
  { gap: 12 },
  Input().name('username').placeholder('用户名'),
  Input().name('password').type('password').placeholder('密码'),
  Button('登录').type('submit').primary()
).onSubmit((formData) => {
  console.log('提交用户名：', formData.get('username'));
})
```

### 5.2 说话式表单校验 `.validate({...})`

用户体验最好的表单校验是什么样？**没碰过的输入框别一上来就满屏飘红；用户改过某项（或点了提交）才精准提示那一项的错误。**
Kanso 的 `.validate()` 把这套交互直接内置了：

```ts
import { Button, Column, Input, Text, When, model, view } from '@kanso/core';

export const RegisterForm = model({
  email: '',
  password: '',
  setEmail(v: string) {
    this.email = v;
    RegisterForm.touch('email'); // 用户输入后标记该字段已触碰
  },
  setPassword(v: string) {
    this.password = v;
    RegisterForm.touch('password');
  },
  submit() {
    // touch() 不传参会标记所有字段并返回整体是否通过校验！
    if (!RegisterForm.touch()) return;
    alert(`注册成功：${this.email}`);
  },
}).validate({
  email: (v) => (v.includes('@') ? null : '请输入包含 @ 的有效邮箱'),
  password: (v) => (v.length >= 6 ? null : '密码长度至少需要 6 位'),
});

export const RegisterView = view(RegisterForm, (m) =>
  Column(
    { gap: 10, pad: 20 },
    Input().placeholder('工作邮箱').value(m.email).onInput(m.setEmail),
    // errorOf('email') 只有在字段已触碰且不合法时才返回错误文案，否则返回 ''
    When(m.errorOf('email'), Text(m.errorOf('email')).danger().font(12)),

    Input().type('password').placeholder('设置密码').value(m.password).onInput(m.setPassword),
    When(m.errorOf('password'), Text(m.errorOf('password')).danger().font(12)),

    Button('立即创建账号').primary().click(m.submit)
  ).card().maxWidth(380)
);
```

### 5.3 零踩坑原生拖拽（`.draggable()` + `.onDrop()`）

写过原生 HTML5 Drag & Drop 的同学都知道有个巨坑：放置区如果不手动写 `ondragover = e => e.preventDefault()`，`ondrop` 死活不会触发。
在 Kanso 里，**你只管写 `.onDrop(...)`，底层的 `dragover` 放行 Kanso 自动帮你补齐！**

```ts
// 拖拽卡片
Row(Text(task.title))
  .card()
  .pad(12)
  .draggable()
  .onDragStart((e) => e.dataTransfer?.setData('text/plain', task.id))

// 看板目标列（一句 .onDrop 直接搞定！）
Column({ gap: 8, pad: 12 }, /* 列内卡片... */)
  .panel()
  .onDrop((e) => {
    const taskId = e.dataTransfer?.getData('text/plain');
    if (taskId) m.moveTaskToColumn(taskId, 'done');
  })
```

---

## 第六课：组件拆分、私有局部状态与零 `<Provider>` 跨层传值

### 6.1 怎么拆分子组件？（就是最普通的 TS 函数！）

在 Kanso 里没有神秘的组件生命周期规范，**普通函数就是子组件**：

```ts
// ① 无参纯静态子组件：编译期甚至会直接内联融合进父组件的 <template> 里，0 运行时开销！
const BrandHeader = () =>
  Row(
    Text('Kanso Cloud').heading(3),
    Badge('PRO').pill().primary()
  ).gap(8).middle();

// ② 带参数的复用卡片组件
function StatCard(label: string, valueFn: () => string, accent: string) {
  return Column(
    { gap: 4, pad: 16 },
    Text(label).font(12).muted(),
    Text(valueFn).font(26).bold().mono().color(accent)
  ).card();
}
```

### 6.2 组件私有局部状态：`.create()`

全局共享状态我们直接用 `export const Store = model({...})`；
那如果页面上有 **4 个看板列**，每一列底部都有一个各自独立的“快捷新建输入框”，怎么让它们互不干扰？
用同一个蓝图调用 **`.create(初始覆盖值?)`** 即可！**全局状态和局部状态是 100% 同一套语法**：

```ts
const QuickDraft = model({
  text: '',
  setText(v: string) { this.text = v; },
  clear() { this.text = ''; },
});

function KanbanColumn(columnTitle: string, onAdd: (title: string) => void) {
  // 每次调用 KanbanColumn 都会克隆出一份完全隔离的局部状态实例！
  const draft = QuickDraft.create();

  return Column(
    { gap: 10, pad: 14 },
    Text(columnTitle).bold(),
    Row(
      { gap: 6 },
      Input().grow().placeholder('回车快速建单...').value(() => draft.text).onInput(draft.setText),
      Button('+').primary().click(() => {
        if (!draft.text.trim()) return;
        onAdd(draft.text.trim());
        draft.clear();
      })
    )
  ).panel();
}
```

### 6.3 跨深层组件共享数据：告别 `<Context.Provider>` 套娃金字塔

Kanso 内部有一棵自动维护的 `Owner` 所有权树，父 `view` 用 `provide(Token, 值)` 放进去，底下隔了十层的子 `view` 直接 `inject(Token)` 就能拿出来，**不产生任何多余的包装标签**：

```ts
import { Badge, Column, createToken, inject, provide, view } from '@kanso/core';

// 1. 创建一个带默认值的类型安全令牌
const TenantToken = createToken<{ orgName: string }>({ orgName: '默认空间' });

// 2. 深层子视图直接 inject
const DeepUserBadge = view(() => {
  const tenant = inject(TenantToken);
  return Badge(`所属组织：${tenant.orgName}`).pill();
});

// 3. 顶层父视图直接 provide，干净利落！
const WorkspaceRoot = view(() => {
  provide(TenantToken, { orgName: '简素研发中心' });
  return Column({ gap: 12 }, DeepUserBadge());
});
```

### 6.4 清理副作用 `onCleanup`、退场动画 `onExit` 与错误边界 `Catch`

```ts
import { Button, Catch, Column, Text, onCleanup, onExit, view } from '@kanso/core';

const LiveClock = view(() => {
  // 1. 视图销毁（比如被 When 切走或路由跳转）时自动清理定时器
  const timer = setInterval(() => console.log('tick'), 1000);
  onCleanup(() => clearInterval(timer));

  // 2. 节点被移除前先播放原生 Web Animations 淡出动画，播完才真正卸载 DOM！
  let elRef: HTMLElement | null = null;
  onExit(() => elRef?.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 180 }).finished);

  return Text('实时时钟运行中').ref((el) => { elRef = el; });
});

// 3. 局部异常隔离墙：子组件抛错绝不白屏，点一下 reset 原地满血复活！
const SafeWidget = () =>
  Catch(
    () => LiveClock(),
    (err, reset) => Row(
      Text(`组件开小差了：${err.message}`).danger(),
      Button('一键恢复').primary().click(reset)
    )
  );
```

---

## 第七课：开箱即用 —— `@kanso/ui` 官方组件库与 `.use()` 万能生态桥

### 7.1 原生顶层弹窗（`@kanso/core`）与 `@kanso/ui` 高阶组件

Kanso 充分利用现代浏览器的 `<dialog>` Top-Layer 与 WAI-ARIA 标准，零 Portal、零 `z-index: 99999` 大战：

```ts
import { Button, Column, Dialog, Popover, Text } from '@kanso/core';
import {
  Combobox,
  Drawer,
  DynamicVirtualList,
  SortableList,
  Tabs,
  Tooltip,
  sparklineDirective,
} from '@kanso/ui';
```

常用高阶组件速览：
- **`Dialog({ open: m.open, onClose: m.close, title: '确认', content: () => ... })`**：居中模态框（自带背景毛玻璃遮罩、`Esc` 关闭与焦点保护）。
- **`Drawer({ open: m.drawerOpen, onClose: m.closeDrawer, side: 'right', width: 420, title: '详情抽屉', content: () => ... })`**：左右侧滑抽屉。
- **`Tabs({ active: m.tab, onChange: m.setTab, items: [{ id: 'a', label: '概览', badge: 3, content: () => ... }] })`**：支持键盘左右方向键切换的无障碍标签页。
- **`Combobox({ value: m.assignee, onChange: m.setAssignee, options: [{ value: 'lin', label: '林工', hint: '前端' }] })`**：可实时搜索过滤 + `↑ / ↓ / Enter / Esc` 全键盘操作的下拉命令选择框。
- **`Tooltip('快捷键 ⌘K', Button('搜索'))`**：悬停与键盘聚焦浮层提示。
- **`SortableList({ items: m.steps, key: s => s.id, onReorder: m.setSteps, renderItem: item => ... })`**：拖拽排序列表。
- **海量数据虚拟滚动双雄**：
  - 固定行高 10 万行：用 `@kanso/core` 的 `VirtualList({ items, itemHeight: 36, height: 400, renderItem })`；
  - **不定高动态测量 10 万行**：用 `@kanso/ui` 的 `DynamicVirtualList({ items, estimatedItemHeight: 56, height: 400, renderItem })`（内置 $O(\log N)$ Fenwick 树动态维护偏移量！）。

### 7.2 万能原生 DOM 生态桥：`.use(directive, options?)`

*“老师，我想在 Kanso 里用 ECharts、Monaco 编辑器、Three.js、或者自己画 Canvas 怎么办？需要等别人写 `kanso-echarts` 封装包吗？”*

**完全不需要！** 只要有 `.use()`，全天下所有的原生 JS 库都是 Kanso 的一等公民。
写一个指令（`DomDirective<DOM元素类型, 参数类型>`）只需要固定三步：**挂载初始化 -> `update` 响应信号 -> `destroy` 自动销毁**：

```ts
import { Box, Column, view, type DomDirective } from '@kanso/core';

// 示例：15 行把任意第三方图表库（以 ECharts 为例）接进 Kanso 信号系统！
const echartsDirective: DomDirective<HTMLDivElement, Record<string, unknown>> = (el, initialOption) => {
  const chart = myEcharts.init(el);
  chart.setOption(initialOption);

  const onResize = () => chart.resize();
  window.addEventListener('resize', onResize);

  return {
    // 每当传入的信号数据变化，Kanso 自动调用 update！
    update(nextOption) {
      chart.setOption(nextOption);
    },
    // 每当节点从页面卸载，Kanso 自动调用 destroy 释放内存！
    destroy() {
      window.removeEventListener('resize', onResize);
      chart.dispose();
    },
  };
};

// 在视图里一行直连！甚至可以直接用 @kanso/ui 自带的 sparklineDirective 画高清 Canvas 趋势图：
export const MetricsPanel = view(DashboardStore, (m) =>
  Column(
    { gap: 12 },
    // 接入自定义 ECharts 指令
    Box().fullWidth().height(280).use(echartsDirective, () => m.chartOption),
    // 或者零外部依赖直接画高清 Canvas 折线面积图
    Box().as('canvas').fullWidth().height(76).use(sparklineDirective, () => ({
      values: [...m.trendPoints],
      color: '#6366f1',
    }))
  )
);
```

---

## 第八课：多页路由、DevTools 源码拾取与无浏览器 `0ms` 单测

### 8.1 类型安全路由（`@kanso/router`）

路径里的 `:id` 参数会自动通过 TypeScript 模板字面量推导出精确类型，写错参数名直接编译期报错：

```ts
import { Link, RouterOutlet, createRouter, route } from '@kanso/router';
import { Column, Row, Text } from '@kanso/core';

export const router = createRouter({
  mode: 'hash', // 支持 'history' | 'hash' | 'memory'
  useViewTransitions: true, // 自动启用浏览器原生平滑视图过渡动画！
  routes: [
    route({
      path: '/',
      view: () => Text('首页总览').heading(1),
    }),
    route({
      path: '/projects/:projectId',
      // 路由跳转前并行预加载数据（消除瀑布流等待）
      preload: ({ params }) => ProjectStore.load(params.projectId),
      // ctx.params().projectId 自动推导为 string 类型！
      view: (ctx) => Text(() => `当前项目 ID：${ctx.params().projectId}`),
    }),
    route({
      path: '/settings',
      // 按需懒加载代码分包
      lazy: () => import('./views/settings').then((m) => m.SettingsView),
    }),
  ],
});

export const Shell = () =>
  Column(
    Row({ gap: 16, pad: 16 }, Link({ to: '/', children: '首页' }), Link({ to: '/projects/kanso-1', children: '项目详情' })),
    RouterOutlet(router)
  );
```

### 8.2 开发调试与时间旅行（`@kanso/devtools`）

在入口 `main.ts` 里挂上 `mountDevtools`：

```ts
import { mountDevtools } from '@kanso/devtools';

if (import.meta.env.DEV) {
  mountDevtools({
    models: { cart: CartStore, auth: RegisterForm },
  });
}
```

你将立刻获得两大调试超能力：
1. **状态快照时间旅行（Time-Travel）**：点击 `+ 记录快照`，随便在页面上增删改查后，随时一键把整套业务状态回滚到任意历史时刻；
2. **`Alt + 左键点击` 视觉源码溯源**：按住键盘 `Alt` 键（或点击悬浮窗里的 `🎯 拾取`）把鼠标移到页面任意按钮、卡片上，直接浮现 `<button> · src/views/cart.ts:42`，再也不用全局搜文案找组件在哪了！

### 8.3 为什么 Kanso 的业务代码最好写单测？

因为 `model` 彻底脱离了 DOM！测购物车满减、表单校验、异步状态机，**连 `happy-dom / jsdom` 都不需要启动**，直接在 Vitest 里像测普通 Python / TS 函数一样 `0ms` 跑完：

```ts
import { expect, test } from 'vitest';
import { CartStore } from './cart.model';

test('满减与商品勾选算价准确无误', () => {
  // 用 .create() 创建干净隔离的测试实例
  const cart = CartStore.create({ coupon: 50, vip: false });

  cart.addItem('TypeScript 实战指南', 100);
  expect(cart.items.length).toBe(3);

  cart.toggleItem(1); // 取消勾选第 1 件商品
  expect(cart.payable).toBe(1299 + 100 - 50);

  cart.dispose();
});
```

---

## 课后小抄：React / Vue 老手转 Kanso 一表通 & 五大新手错题本

### 1. 跨框架概念速查对照表

| 你以前想做的事 | React / Vue 习惯写法 | Kanso 的“说话式”写法 |
| :--- | :--- | :--- |
| 纵向 / 横向 Flex 布局 | `<div className="flex flex-col gap-3">` | `Column({ gap: 12 }, ...)` / `Row({ gap: 12 }, ...)` |
| 左右顶开两端对齐 | `justify-between items-center` | `Row(左, Spacer(), 右).between()` |
| 定义状态并深层修改数组 | `setItems(prev => prev.map(...))` | `model({ items: [...] })` 里直接 `this.items[0].done = true` |
| 计算派生属性 | `useMemo(() => ..., [deps])` / `computed` | `model` 里直接写原生 `get total() { return ... }` |
| 监听参数拉后端接口 | `useEffect` + 手写 `AbortController` | `model(...).resource('data', s => s.id, (id, { signal }) => ...)` |
| 条件显示元素 | `{isVip ? <Badge /> : null}` / `v-if` | `When(m.isVip, Badge('VIP'))` |
| 列表循环渲染 | `{list.map(x => <Row key={x.id} />)}` / `v-for` | `For(m.list, (item) => Row(Text(item.name)))` |
| 组件内私有独立状态 | `const [draft, setDraft] = useState('')` | `const draft = DraftBlueprint.create()` |
| 跨层级共享上下文 | `<ThemeCtx.Provider value={...}>` 套娃 | `provide(Token, val)` + `inject(Token)`（零包装节点） |
| 接入 ECharts / Canvas | `useRef` + `useEffect` 手动同步与销毁 | `.use(myDirective, () => m.chartData)` |
| 封装嵌入老 React/Vue 项目 | 无法跨框架混用或需带 40KB 运行时 | `defineElement('my-widget', MyView)` 导出 `< 3 KB` 原生 Web Component |

---

### 2. Kanso 老师的“五大新手错题本”（必看防踩坑！）

1. **❌ 错题一：以为 `view()` 会像 React 组件一样每次状态变了重新执行**
   - *错误写法*：在 `view(Store, (m) => { const label = m.count > 5 ? '多' : '少'; return Text(label); })` 的函数体顶层先把 `m.count` 算成死字符串变量 `label`。
   - *正确理解*：`view` 函数体只跑 1 次！想让表达式保持响应式，直接把表达式写进原语槽位里：`Text(m.count > 5 ? '多' : '少')`，或者在 `model` 里写成 `get label() { return this.count > 5 ? '多' : '少'; }` 再传 `Text(m.label)`！

2. **❌ 错题二：把动态变化的状态传给静态布局修饰词（如 `.pad(m.dynPad)`）**
   - *原因*：`.pad()` / `.gap()` / `.width()` 是专门在构建期蒸发成静态 CSS 类的。
   - *正确写法*：静态常量用 `.pad(16)`；需要随信号实时动画或拖拽改变的尺寸/位置，一律用 `.css({ padding: m.dynPad })`！

3. **❌ 错题三：在 `model` 里还苦哈哈地手写浅拷贝 `this.list = this.list.map(...)`**
   - *正确写法*：Kanso `model` 已经内置了惰性深层代理！放心大胆地像写 Python 一样 `this.list.push(item)`、`this.list.splice(idx, 1)`、`item.done = !item.done`，不仅代码少一半，而且性能更好（只唤醒真正变了的那个叶子字段）！

4. **❌ 错题四：在 `view` 里手写 `fetch` 拉取首屏或联动数据**
   - *正确写法*：网络请求属于状态图层的职责。把请求放进 `model(...).resource(...)`（自动享受 `AbortSignal` 防竞态取消与 SSR 服务端等待），界面层只管用 `Match(m.res, { loading, error, ready })` 优雅声明三种画面即可。

5. **❌ 错题五：用 `z-index: 9999` 的绝对定位 `Box` 手搓弹窗和侧边抽屉**
   - *正确写法*：直接用 `@kanso/core` 的 `Dialog` / `Popover` 或 `@kanso/ui` 的 `Drawer`！它们基于浏览器原生顶层（Top-Layer `<dialog>`），永远不会被父元素的 `overflow: hidden` 裁切，还自带无障碍键盘 `Esc` 关闭与焦点还原。

---

## 结业实战作业：去演练场亲手试一试！

光看不练假把式！老师给你准备好了零配置的 **三栏实时 AOT 编译演练场**：
- 在终端运行：`pnpm dev:playground`（或直接访问在线版 [https://jasper-jiang01.github.io/kanso/](https://jasper-jiang01.github.io/kanso/)）
- 左栏随便改两行本文学到的 `Row / Column / When / For / model`，右栏就能**实时看到 Rust/AOT 编译器帮你生成的 `<template>` 和 `_k0` 原子 CSS**！

祝你在 Kanso 的世界里，重新找回写代码最纯粹、最直觉的快乐！
