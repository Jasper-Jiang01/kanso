<div align="center">

<img src="./docs/assets/banner.svg" alt="Kanso（简素）— 像写 Python 一样用纯 TypeScript 构建前端界面" width="100%" />

<br />

[![CI](https://github.com/Jasper-Jiang01/kanso/actions/workflows/ci.yml/badge.svg)](https://github.com/Jasper-Jiang01/kanso/actions/workflows/ci.yml)
![Core Runtime](https://img.shields.io/badge/核心运行时-2.93%20KiB%20gzip-10b981)
![Compiler](https://img.shields.io/badge/编译器-Rust%20Oxc%20静态蒸发-6366f1)
![Zero JSX](https://img.shields.io/badge/代码风格-Python%20说话式纯%20TS-3b82f6)
[![License: MIT](https://img.shields.io/badge/开源协议-MIT-f59e0b.svg)](./LICENSE)

[English](./README.md) · **简体中文** · [官方语法指南](./docs/SYNTAX_GUIDE.md) · [在线实时编译演练场](https://jasper-jiang01.github.io/kanso/) · [架构设计白皮书](./ARCHITECTURE.md) · [AI 零幻觉规范 (`llms.txt`)](./llms.txt)

</div>

---

## 为什么要重新设计一套前端架构？

过去十余年，主流前端框架（React、Vue、Angular）在不断迭代语法细节，但底层始终被困在同一个三十年前的旧范式里：

1. **甩不掉的“超文本标签”历史包袱**：无论是 JSX（在 JS 里嵌 XML）还是 SFC 模板（在 HTML 里嵌指令），本质上都在用 1993 年排版静态文档用的 `<div>` 尖括号金字塔拼装现代交互软件，同时还得维护割裂的 `.css` 文件与沉重的专属 IDE 语言服务器（LSP）。
2. **业务状态被囚禁在“视觉组件树”中**：把状态塞进 UI 函数导致“状态一变、组件重跑”，进而衍生出 `useState / useMemo / useCallback / useEffect` 依赖数组失控、闭包过期、`<Context.Provider>` 层层套娃，最后又不得不引入外部状态库把状态从组件树里“抢救”出来。
3. **让用户的浏览器替编译器背负运行时税**：在客户端塞入 40 KB+ 的虚拟 DOM Diff、Fiber 调度器与合成事件层，每次局部数据跳动都要重新构造对象树做比对。

**Kanso（简素）** 彻底跳出了这条同质化路线：将 **Python“说话式”的简洁直觉**、**独立于 UI 的扁平信号状态图（State-Graph First）** 与 **基于 Rust `oxc-parser` 的构建期静态蒸发（AOT Evaporation）** 融为一体——在保持完整工程能力的同时，将核心运行时压缩到了 **`2.93 KiB`（gzip）**。

---

## 30 秒直观体验：像说话一样写前端

在 Kanso 中，所有代码都是 **100% 标准 `.ts`**——**没有 `.tsx`、没有 HTML 模板、没有 `.css` 文件、不需要任何专属 IDE 插件**。即使从未接触过该框架的人，也能顺着像读自然语言一样一眼读懂：

```ts
import { Badge, Button, Column, For, Input, Row, Spacer, Text, When, model, mount, view } from '@kanso/core';

// 1. 状态与逻辑：像写 Python class 一样平铺直叙，完全脱离 DOM，可在 Node 中 0ms 跑单测
//    普通字段 = 细粒度信号 | 原生 get = 惰性缓存派生 | 普通方法 = 自动绑定 this + 自动批处理
export const TodoStore = model({
  draft: '',
  items: [
    { id: 1, title: '用 Rust Oxc 在编译期蒸发静态布局树', done: true, originHours: 8 },
    { id: 2, title: '将核心运行时死守在 3 KB gzip 红线以内', done: false, originHours: 5 },
  ],

  get remaining(): number {
    return this.items.filter((i) => !i.done).length;
  },

  setDraft(text: string) {
    this.draft = text;
  },
  add() {
    if (!this.draft.trim()) return;
    // Python 式深层直接变更 —— 无需 [...this.items] 浅拷贝样板！
    this.items.unshift({ id: Date.now(), title: this.draft.trim(), done: false, originHours: 2 });
    this.draft = '';
  },
  toggle(id: number) {
    // find 需要遍历查找，修改 done 可跳过列表键扫描。
    const hit = this.items.find((i) => i.id === id);
    if (hit) hit.done = !hit.done;
  },
}).persist('kanso-todos-v1'); // 一行代码自动双向同步 localStorage！

// 2. 界面投影：全局严格只执行一次（Run-Once），无重渲染、无闭包陷阱
const TodoApp = view(TodoStore, (m) =>
  Column(
    { gap: 12, pad: 20 },
    Row(
      Text('迭代任务清单').heading(2),
      Spacer(),
      Badge(`剩余 ${m.remaining} 项`).primary()
    ).middle(),

    Row(
      { gap: 8 },
      Input().grow().placeholder('输入新任务…').value(m.draft).autofocus().onInput(m.setDraft),
      Button('添加').primary().click(m.add)
    ),

    When(
      m.items.length > 0,
      For(m.items, (item) =>
        Row(
          Text(item.title).bold().pointer().click(() => m.toggle(item.id)),
          Spacer(),
          When(item.done, Badge('已完成').success()),
          Text(`预估 ${item.originHours}h`).font(12).muted().strike()
        )
          .card()
          .pad(12)
          .middle()
      ),
      Text('全部清空，享受今天吧！').muted().center()
    )
  ).maxWidth(520).center()
);

mount(TodoApp, document.getElementById('app')!);
```

### 编译期发生了什么？（零黑盒 · 静态蒸发）
你写的是上面优雅的口语化 TypeScript；构建期 `@kanso/compiler`（基于 Rust `oxc-parser`）会将其静态折叠为浏览器 C++ 原生 `<template>.cloneNode(true)`、去重原子 CSS 以及精确到单个文本节点的 $O(1)$ 直连绑定：

```js
// @kanso/compiler 编译产物示意 —— 零虚拟 DOM，零组件函数重执行！
const _t0 = _tpl('<div class="_col _g_12px _p_20px _mw_520px _mxa"><div class="_row _al_center"><h2 class="_text _h2">迭代任务清单</h2><div class="_grow"></div><span class="_badge _t_primary"> </span></div>...</div>');
// 动态表达式自动包裹信号读取，直接靶向修改目标 Text 节点：
_text(_n0, () => `剩余 ${m.remaining} 项`);
```

---

## React vs. Kanso：实现同一个“防竞态异步搜索卡片”

以业务中最常见的“输入触发异步搜索（自动取消过期请求、无闭包过期、无内存泄漏）”为例，直观对比两者的心智负担与运行时成本：

<table>
<tr>
<th width="50%">React (~42 KB gzip · JSX + CSS 文件 + useEffect)</th>
<th width="50%">Kanso (2.93 KiB gzip · 100% 纯 TypeScript)</th>
</tr>
<tr>
<td>

```tsx
// SearchCard.tsx（还需额外维护 SearchCard.module.css）
import { useState, useEffect } from 'react';
import styles from './SearchCard.module.css';

export function SearchCard() {
  const [query, setQuery] = useState('kanso');
  const [data, setData] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);

  useEffect(() => {
    const ctrl = new AbortController();
    setLoading(true);
    setError(null);

    fetch(`/api/pkg?q=${query}`, { signal: ctrl.signal })
      .then((r) => r.json())
      .then((res) => {
        if (!ctrl.signal.aborted) {
          setData(res);
          setLoading(false);
        }
      })
      .catch((err) => {
        if (!ctrl.signal.aborted) {
          setError(err);
          setLoading(false);
        }
      });

    return () => ctrl.abort();
  }, [query]); // 每次敲键盘都会整组件重执行 + VDOM Diff

  return (
    <div className={styles.card}>
      <input
        className={styles.input}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      {loading && <span className={styles.badge}>加载中…</span>}
      {error && <p className={styles.err}>{error.message}</p>}
      {!loading && !error && data.map((p) => <p key={p}>{p}</p>)}
    </div>
  );
}
```

</td>
<td>

```ts
// search.ts —— 零 JSX、零 .css 文件、零 useEffect！
import { Badge, Column, For, Input, Match, Text, model, view } from '@kanso/core';

export const SearchStore = model({
  query: 'kanso',
  setQuery(q: string) { this.query = q; },
}).resource('results', (s) => s.query, (q, { signal }) =>
  // 内置 AbortSignal 自动中断上一次未完成请求！
  fetch(`/api/pkg?q=${q}`, { signal }).then((r) => r.json())
);

export const SearchCard = view(SearchStore, (m) =>
  Column(
    { gap: 10, pad: 16 },
    Input().value(m.query).onInput(m.setQuery),
    Match(m.results, {
      loading: () => Badge('加载中…').primary(),
      error: (e) => Text(e.message).danger(),
      ready: (list: string[]) => For(list, (pkg) => Text(pkg).mono()),
    })
  ).card()
);
```

* **`SearchStore`** 完全不依赖 DOM，可在 Node 中 `0ms` 直接跑单测。
* **`SearchCard`** 全局**只执行一次**，打字绝不重跑视图、绝不比对虚拟 DOM。
* **`.card()` 与 `{ gap: 10, pad: 16 }`** 在构建期直接蒸发为去重原子 CSS。

</td>
</tr>
</table>

---

## 核心架构设计（四大差异化支柱）

```mermaid
flowchart LR
  subgraph Compile["构建期 · @kanso/compiler (Rust Oxc)"]
    TS["纯 .ts 说话式空间原语代码"] --> OXC["Oxc AST 静态降维编译器"]
    OXC --> TPL["原生 &lt;template&gt; 克隆模板"]
    OXC --> CSS["零运行时去重原子 CSS"]
    OXC --> WALK["预解析 O(1) _walk() 节点指针"]
  end

  subgraph Run["运行时 · @kanso/core/runtime (2.93 KiB gzip)"]
    MODEL["脱离 DOM 的独立状态图 · model()"] -->|"Push-Pull 无闪烁信号"| SLOTS["靶向 Text / Attr / LIS 列表更新"]
    TPL -->|"cloneNode(true)"| DOM["持久真实的原生 DOM"]
    WALK --> SLOTS
    SLOTS -->|"O(Δ) 精确直改"| DOM
  end
```

### 1. Python 式的“说话式”纯 TS 表达（Zero JSX · Zero CSS Files）
* **说人话，不说标签与配置黑话**：用 `When(条件, 界面, 否则?)`、`For(列表, item => ...)`、`Row(左, Spacer(), 右)`、`.between()`、`.middle()`、`.card()`、`.pill()`、`.muted()`、`.strike()`、`.autofocus()`、`.draggable()`、`.onDrop()` 直接描述意图，编译期 100% 静态蒸发为零额外体积。
* **编译期自动响应式兜底**：`Text(m.count)`、`.bg(m.active ? '#ff5000' : 'transparent')`、`For` 内部的 `item.title` 在编译期自动包裹为信号订阅，**无需手写满屏 `() =>` 与 `item()` 空括号**。
* **伪类、父子联动悬停、容器查询、响应式 `Picture` 与跨模块常量折叠**：`.hover({...})`、`.group()` + `.groupHover({...})`、`.dark({...})`、`.sm()/.md()/.lg()`、`.container()` + `.cq(480, {...})`、纯 TS `keyframes()` + `.animate()`、响应式艺术指导 `Picture(src, { mobile, avif, webp })`、一等公民矢量 `Svg()` 与强类型 `.css({...})` 在构建期自动提取为去重原子 CSS（生产构建自动压缩为 `_k0, _k1` 极短哈希类名）；模块内无参纯子视图及跨文件导入的静态常量字典（如 `Svg(VIVO_SVGS.logo)`）在编译期直接折叠进 `<template>`，零动态绑定开销。

### 2. 状态图优先，视图只是无状态一次性投影（State-Graph First）
* **扁平 `model({...})` + 惰性深层变更代理 + 说话式校验**：不仅顶层字段是信号，嵌套对象与数组同样支持 Python 式直接变更（`this.items.push(...)`、`this.items[0].done = true` 均可直接写入。非键字段变化且不影响筛选和排序时，列表可跳过键扫描）；内置 `.validate({ field: fn })` 响应式表单校验（`errors / isValid / errorOf / touch`）、带 `AbortSignal` 自动取消旧请求的 `.resource()` 异步状态机与 `.persist()` 本地持久化。
* **局部实例与零 `<Provider>` 依赖共享**：全局共享直接导出 `model({...})`；组件内独立局部状态直接调用 `const local = Draft.create()`；跨深层视图共享直接用 `Owner` 所有权树上的 `createToken / provide / inject`，**零额外包装 DOM 节点**。
* **天然支持 100% 状态保留 HMR 与 `@kanso/devtools` 时间旅行回滚**。

### 3. 原生生态万能指令桥 `.use()` 与 `@kanso/ui` 官方组件套件
* **`.use(directive, options?)` 零适配层直连**：无需等待“Kanso 版封装包”，一行 `.use()` 将 ECharts、Canvas 2D、Monaco、WebGL、Observer 等任意原生 JS 生态直接接入 Kanso 信号响应式更新与 `Owner` 自动销毁树。
* **`@kanso/ui` 零依赖无头与空间组件库（`4.74 KiB` gzip，支持按需 Tree-Shaking）**：内置 WAI-ARIA 键盘无障碍 `Tabs`、原生 `<dialog>` 侧滑抽屉 `Drawer`、可搜索下拉 `Combobox`、`Tooltip`、拖拽排序 `SortableList`、基于 Fenwick 树 $O(\log N)$ 前缀和的 10 万行可变行高虚拟列表 `DynamicVirtualList` 与高清 Canvas 趋势图指令 `sparklineDirective`。
* **DevTools `Alt+Click` 视觉元素源码溯源**：按住 `Alt` 点击页面任意 DOM 元素（或开启 `🎯 拾取`），即可直接定位到生成该元素的 `.ts` 源码文件与行号（`data-k-loc`）。

### 4. 零外部依赖乱序流式 Edge SSR 与原地无损水合（`@kanso/ssr`）
* 每个 SSR 请求独享文档、响应式队列和主题。`renderSSRAsync` 和 `renderToStreamAsync` 无需安装全局 DOM。自定义节点可使用 `RawHTML(doc => doc.createTextNode('hello'))`，可变模型需按请求创建。`AsyncBoundary` 支持按完成顺序推送分块。
* **原地无损岛屿水合（`Island` / `hydrateIslands`）**：客户端水合不清空、不重建服务端 DOM 节点，保留输入框焦点并自动重放脚本加载前的首次点击事件。

---

## 在线实时编译演练场 & 生产级实战案例

以下演练场与完整实战应用均在仓库 `examples/` 下，**100% 纯 `.ts` 编写，零 `.tsx`、零 `.html` 模板、零 `.css` 文件、零手写 `<style>` 标签**：

### 0. 三栏实时 AOT 编译演练场（`examples/playground`）
直接在浏览器左栏编辑纯 TypeScript 代码，`@kanso/compiler/browser` 会在 `< 5 ms` 内将其静态蒸发为右栏的原生 `<template>`、`_walk()` 指针与原子 CSS，同时在中栏提供真实交互预览与一键状态时间旅行回滚。
* **在线体验**：[https://jasper-jiang01.github.io/kanso/](https://jasper-jiang01.github.io/kanso/) *（GitHub Pages 自动构建部署）*
* **本地启动**：`pnpm dev:playground`

### 1. 简流 FlowBoard（`examples/flowboard`）—— Linear / 飞书项目级 B2B 敏捷协同工作台
涵盖 `@kanso/router` 多路由切换、四列看板跨列原生拖拽、每列独立局部状态（`ColumnQuickDraft.create()`）快捷建单、列表行内双击原地重命名与多选批量流转、`⌘K` 全局键盘命令面板、实时负载可视化与 `localStorage` 自动持久化。

```bash
pnpm --filter @kanso/flowboard dev
```

### 2. 淘宝商城 PC 版还原（`examples/taobao`）—— 高信息密度 B2C 电商交易闭环
涵盖 `AbortSignal` 防竞态类目/搜索异步引擎、中文 IME 保护搜索胶囊、细粒度 $O(1)$ 秒杀倒计时、商品多规格 SKU 弹窗，以及实时联动的跨店满减算价引擎（`每满 ¥300 减 ¥40` + 88VIP 红包叠加 + DevTools 时间旅行）。

```bash
pnpm --filter @kanso/taobao dev
```

### 3. vivo 商业官网 1:1 还原（`examples/vivo`）—— 旗舰品牌门户全量实测
1:1 像素与交互还原 `vivo.com.cn`：涵盖吸顶透明/毛玻璃导航切换、五大系列 40 款机型双层正背面悬浮大菜单与分页轮播、全局即时搜索抽屉、基于 `Picture()` 的桌面/移动自适应错落瀑布流、`.groupHover()` 父子联动缩放与胶囊按钮变色、社媒二维码浮层与加购闭环——**整站含 40 款商品数据与 Kanso 运行时总包体仅约 `22 KB` JS + `3.5 KB` 原子 CSS（gzip）**。

```bash
pnpm dev:vivo
```

[可交互商城示例](examples/vivo/shop/README.md) 在同一开发服务器的 [/shop/](http://localhost:5198/shop/) 路径运行。包含本地商品图、搜索、选配、购物袋、模拟结算和三浏览器测试。

---

## 实测包体积红线与性能基准

### 核心包生产体积（`pnpm size`，CI 强校验）

[体积与性能门禁](scripts/PERFORMANCE.md) 分别检查库入口、按需导入、默认 Widget 和 Demo。以下为 Node 22 下的实测值。

| 包 / 入口 | 核心职责 | Gzip | Brotli |
| :--- | :--- | ---: | ---: |
| **`@kanso/core/runtime`** | **AOT 编译目标核心运行时（零分配信号内核、全局点击事件委托、LIS `List`、中文 IME 保护）** | **3,005 B** | **2,749 B** |
| `@kanso/core/model` | 脱离 DOM 的扁平状态图、惰性深层代理、`.validate()` 表单校验、`AbortSignal` 资源与 `.persist()` | **2,968 B** | **2,745 B** |
| `@kanso/core/virtual` | 10 万行级模运算槽位池化定高虚拟列表（`VirtualList`） | **1,028 B** | **921 B** |
| `@kanso/ui` | 官方无头与空间组件库（`Tabs`、`Drawer`、`Combobox`、`Tooltip`、`SortableList`、Fenwick 可变行高 `DynamicVirtualList`） | **4,851 B** | **4,379 B** |
| `@kanso/router` | 类型安全信号路由（`:params` 自动推导、`lazy` 分割、`preload`、View Transitions） | **1,989 B** | **1,785 B** |
| `@kanso/devtools` | 实时状态图监控悬浮窗 + `Alt+Click` 视觉源码拾取溯源 + 多快照时间旅行回滚 | **2,969 B** | **2,547 B** |
| `@kanso/testing` | 无 DOM 状态图测试底座 `testModel` + 零 `act()` 视图测试工具 `mountTest` | **897 B** | **765 B** |
| `@kanso/ssr` | 零依赖服务端渲染、乱序流式 `renderToStreamAsync` 与原地无损 `Island` 水合 | **5,228 B** | **4,711 B** |

### 可复现架构基准压测（`pnpm bench`，Node v26）

| 压测场景 | 实测数据 | 架构原因 |
| :--- | :--- | :--- |
| **1,000 格高频行情跳动（5% 变化：VDOM vs Kanso）** | **69.7 µs vs 418.9 µs（快 6.0×）** | $O(\Delta)$ 靶向直改 `Text.data` vs $O(N)$ 虚拟树比对 |
| **菱形信号无闪烁同步传播（100,000 次）** | **5,180,000+ ops/sec**（~0.19 µs/次） | 游标化零内存分配依赖校验，`A → B, C → D` 单次精确收敛 |
| **100,000 行 `VirtualList` 首次挂载** | **1.97 ms**（仅创建 14 个池化 DOM 行） | 模运算固定槽位池复用 + GPU `translateY` |
| **100,000 行 `VirtualList` 大跨度滚动帧** | **74.9 µs / 帧** | 仅占 120Hz 单帧预算（8.33 ms）的不到 1% |
| **修改非键字段（100 / 1,000 / 10,000 行）** | **0 次键扫描，1 次文本写入** | `pnpm bench:list` 按索引修改一个模型字段。`pnpm bench` 的整数组复制与替换用例包含列表协调。 |
| **1,000 行 LIS 整体倒序重排** | **3.88 ms** | 最长递增子序列 100% 复用既有 DOM 节点 |
| **`@kanso/ssr` 服务端 `renderToString` 吞吐** | **79,600+ 页/秒**（12.6 µs/页） | 极简服务端 DOM，零 `jsdom` 开销 |

---

## 最佳切入场景与诚实的架构取舍（Trade-Offs）

### 3 种零风险渐进落地方式
1. **嵌入式微件 / SDK / 浏览器插件（`--template widget`）**：通过 `defineElement('my-widget', MyView)` 一行导出为标准 Web Component，**无需重写老项目**，即可零样式冲突地直接嵌入现有的 React、Vue、Angular 或静态页面，告别 40 KB+ 运行时税。
2. **高频实时看板与 10 万行级大表格**：专门攻克虚拟 DOM 掉帧重灾区——金融/监控高频跳动面板（`69.7 µs` 靶向更新）、AI 多路流式输出界面以及 `VirtualList`（10 万行仅维护 14 个池化 DOM 节点）。
3. **全新纯 TS 单页应用与边缘流式 SSR（`--template spa` / `--template ssr`）**：一套 `.ts` 语言打通脱离 UI 的可测状态图、类型安全路由与 `~80,000 页/秒` 零依赖边缘渲染。

### 什么情况下【不建议】选择 Kanso？
* **团队重度依赖现成 React 专属重型组件库**（如大型后台强绑 Ant Design / MUI 复杂套件），且不希望通过 Web Component 或 `.ref()` 桥接。
* **必须兼容 ES2022 之前的老旧浏览器**：Kanso 刻意抛弃历史兼容包袱，直接建立在现代常青浏览器原生能力（`<template>`、`<dialog>`、Popover API、CSS Variables）之上。
* **团队更偏爱传统 HTML+CSS 分离写法**：Kanso 用类似 SwiftUI / Python 的纯 TS 空间组合替代了尖括号标签与外部样式表。

---

## 快速上手

### 一键创建新项目（3 种落地切入模板）

既可以从零构建全新应用，也可以把 Kanso 编译为标准 Web Component 直接嵌入现有的 React / Vue 老项目：

```bash
npx create-kanso my-app --template spa       # 多路由单页应用 + DevTools 时间旅行
npx create-kanso my-widget --template widget # 原生 Web Component 微件（零侵入嵌入任意 React/Vue 项目）
npx create-kanso my-edge --template ssr      # 边缘流式 SSR + 原地无损水合 Island
```

### 本地运行本仓库

```bash
git clone https://github.com/Jasper-Jiang01/kanso.git
cd kanso
pnpm install

pnpm dev:playground                # 启动三栏实时 AOT 编译演练场 (http://localhost:5195)
pnpm dev:vivo                      # 启动「vivo 官网」1:1 商业门户实战案例 (http://localhost:5198)
pnpm --filter @kanso/flowboard dev # 启动「简流 FlowBoard」敏捷协同工作台 (http://localhost:5190)
pnpm --filter @kanso/taobao dev    # 启动「淘宝商城」完整实战还原案例 (http://localhost:5188)
pnpm dev                           # 启动 VDOM vs Kanso 同屏竞技场与 10 万行虚拟列表工作台

pnpm build                         # 构建工作区包和示例
pnpm test                          # 运行全部单元、编译器、UI 组件、路由、SSR、HMR 测试套件
pnpm size                          # 测量并校验 < 3 KB 核心运行时体积红线
pnpm bench                         # 运行可复现架构性能压测
pnpm bench:list                    # 记录字段修改耗时、键函数调用、绑定执行和 DOM 写入次数
pnpm bench:incremental ../baseline # 与已构建的基线对比编译、Vite 和 SSR 耗时
pnpm bench:modules ../baseline
pnpm perf:check --baseline ../baseline --out performance.json
pnpm exec playwright install --only-shell chromium firefox webkit
pnpm bench:browser --baseline ../baseline --out browser-performance.json
pnpm bench:http --baseline ../baseline --levels 1,32,128 --out ssr-http.json
pnpm test:browser                  # 在三个真实浏览器中执行回归测试
```

[编译器流水线](packages/compiler/IR.md) 说明了 IR 优化、增量编译接口和缓存失效规则。

---

## 天生为 AI Coding Agent 而生

为什么 AI 写复杂 React 项目容易出幻觉？因为上下文被撕裂在 `.tsx` 标签、`.module.css` 类名、`useEffect` 依赖数组与强耦合 DOM 的状态之间。

Kanso 内置了完整的 AI 架构护栏（[`llms.txt`](./llms.txt)、[`.agent/rules/kanso-architecture.md`](./.agent/rules/kanso-architecture.md)、[`.agent/skills/kanso/SKILL.md`](./.agent/skills/kanso/SKILL.md)）：
* **100% 单一标准 `.ts` 上下文**，`tsc --noEmit` 即可在毫秒级完成视图与逻辑全链路静态校验；
* **Python 说话式极简 Token 密度**，无闭合标签冗余；
* **脱离浏览器的 `model` 纯逻辑层**，让 AI Agent 可直接在 Node 终端秒级自测所有业务状态流转。

---

## 开源协议

[MIT](./LICENSE) © Jasper Jiang & Contributors。如果你也认同 **“告别 JSX 标签套娃与虚拟 DOM 历史包袱，回归简洁直觉的纯 TypeScript 工程美学”**，欢迎点亮右上角 **⭐ Star** 支持 Kanso！
