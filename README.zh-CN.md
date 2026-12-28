<div align="center">

<img src="./docs/assets/banner.svg" alt="Kanso（简素）— 像写 Python 一样用纯 TypeScript 构建前端界面" width="100%" />

<br />

[![CI](https://github.com/Jasper-Jiang01/kanso/actions/workflows/ci.yml/badge.svg)](https://github.com/Jasper-Jiang01/kanso/actions/workflows/ci.yml)
![Core Runtime](https://img.shields.io/badge/核心运行时-2.98%20KB%20gzip-10b981)
![Compiler](https://img.shields.io/badge/编译器-Rust%20Oxc%20静态蒸发-6366f1)
![Zero JSX](https://img.shields.io/badge/代码风格-Python%20说话式纯%20TS-3b82f6)
[![License: MIT](https://img.shields.io/badge/开源协议-MIT-f59e0b.svg)](./LICENSE)

[English](./README.md) · **简体中文** · [架构设计白皮书](./ARCHITECTURE.md) · [AI 零幻觉规范 (`llms.txt`)](./llms.txt)

</div>

---

## 为什么要重新设计一套前端架构？

过去十余年，主流前端框架（React、Vue、Angular）在不断迭代语法细节，但底层始终被困在同一个三十年前的旧范式里：

1. **甩不掉的“超文本标签”历史包袱**：无论是 JSX（在 JS 里嵌 XML）还是 SFC 模板（在 HTML 里嵌指令），本质上都在用 1993 年排版静态文档用的 `<div>` 尖括号金字塔拼装现代交互软件，同时还得维护割裂的 `.css` 文件与沉重的专属 IDE 语言服务器（LSP）。
2. **业务状态被囚禁在“视觉组件树”中**：把状态塞进 UI 函数导致“状态一变、组件重跑”，进而衍生出 `useState / useMemo / useCallback / useEffect` 依赖数组失控、闭包过期、`<Context.Provider>` 层层套娃，最后又不得不引入外部状态库把状态从组件树里“抢救”出来。
3. **让用户的浏览器替编译器背负运行时税**：在客户端塞入 40 KB+ 的虚拟 DOM Diff、Fiber 调度器与合成事件层，每次局部数据跳动都要重新构造对象树做比对。

**Kanso（简素）** 彻底跳出了这条同质化路线：将 **Python“说话式”的简洁直觉**、**独立于 UI 的扁平信号状态图（State-Graph First）** 与 **基于 Rust `oxc-parser` 的构建期静态蒸发（AOT Evaporation）** 融为一体——在保持完整工程能力的同时，将核心运行时压缩到了 **`2.98 KB`（gzip）**。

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

  get remaining() {
    return this.items.filter((i) => !i.done).length;
  },

  setDraft(text: string) {
    this.draft = text;
  },
  add() {
    if (!this.draft.trim()) return;
    this.items = [{ id: Date.now(), title: this.draft.trim(), done: false, originHours: 2 }, ...this.items];
    this.draft = '';
  },
  toggle(id: number) {
    this.items = this.items.map((i) => (i.id === id ? { ...i, done: !i.done } : i));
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

## 核心架构设计（四大差异化支柱）

```mermaid
flowchart LR
  subgraph Compile["构建期 · @kanso/compiler (Rust Oxc)"]
    TS["纯 .ts 说话式空间原语代码"] --> OXC["Oxc AST 静态降维编译器"]
    OXC --> TPL["原生 &lt;template&gt; 克隆模板"]
    OXC --> CSS["零运行时去重原子 CSS"]
    OXC --> WALK["预解析 O(1) _walk() 节点指针"]
  end

  subgraph Run["运行时 · @kanso/core/runtime (2.98 KB gzip)"]
    MODEL["脱离 DOM 的独立状态图 · model()"] -->|"Push-Pull 无闪烁信号"| SLOTS["靶向 Text / Attr / LIS 列表更新"]
    TPL -->|"cloneNode(true)"| DOM["持久真实的原生 DOM"]
    WALK --> SLOTS
    SLOTS -->|"O(Δ) 精确直改"| DOM
  end
```

### 1. Python 式的“说话式”纯 TS 表达（Zero JSX · Zero CSS Files）
* **说人话，不说标签与配置黑话**：用 `When(条件, 界面, 否则?)`、`For(列表, item => ...)`、`Row(左, Spacer(), 右)`、`.between()`、`.middle()`、`.card()`、`.pill()`、`.muted()`、`.strike()`、`.autofocus()`、`.draggable()`、`.onDrop()` 直接描述意图，编译期 100% 静态蒸发为零额外体积。
* **编译期自动响应式兜底**：`Text(m.count)`、`.bg(m.active ? '#ff5000' : 'transparent')`、`For` 内部的 `item.title` 在编译期自动包裹为信号订阅，**无需手写满屏 `() =>` 与 `item()` 空括号**。
* **伪类、响应式断点与全属性 `.css({...})` 原子蒸发**：`.hover({...})`、`.focus({...})`、`.sm()/.md()/.lg()` 与强类型逃生舱 `.css({ position: 'fixed', transform: '...' })` 在构建期自动提取为去重原子 CSS，彻底告别样式文件切屏与类名冲突。

### 2. 状态图优先，视图只是无状态一次性投影（State-Graph First）
* **扁平 `model({...})` 统一全局与局部状态**：像写普通对象一样定义字段、`get` 计算属性（支持任意顺序 `this` 互读与惰性缓存）和动作方法（自动绑定 `this` 并 `batch` 批处理）；内置带 `AbortSignal` 自动取消旧请求的 `.resource()` 异步状态机与 `.persist()` 本地持久化。
* **局部实例与零 `<Provider>` 依赖共享**：全局共享直接导出 `model({...})`；组件内独立局部状态直接调用 `const local = Draft.create()`；跨深层视图共享直接用 `Owner` 所有权树上的 `createToken / provide / inject`，**零额外包装 DOM 节点**。
* **天然支持 100% 状态保留 HMR 与 `@kanso/devtools` 时间旅行回滚**。

### 3. 拥抱现代浏览器原生能力（Platform-First）
* 原生顶层 `<dialog>`（`Dialog`）与 Popover API（`Popover`）、**内置中文拼音输入法（CJK IME）防打断保护**、View Transitions 视图过渡、Promise 协同退场动画（`onExit`）、**自动兜底 `dragover preventDefault` 的零踩坑原生拖拽**、直连 ECharts/Monaco/Canvas 等原生生态的 `.ref(el => ...)`，以及一行导出 `< 3 KB` 标准 Web Component 的 `defineElement()`。

### 4. 零外部依赖流式 Edge SSR 与原地无损水合（`@kanso/ssr`）
* 无需 `jsdom`/`happy-dom`，在 Node.js 或边缘 Worker 中达 **~80,000 页/秒** 渲染吞吐，并通过 `AsyncLocalStorage`（`renderSSRAsync`）保障高并发请求隔离。
* **原地无损岛屿水合（`Island` / `hydrateIslands`）**：客户端水合不清空、不重建服务端 DOM 节点，保留输入框焦点并自动重放脚本加载前的首次点击事件。

---

## 仓库内置两大真实生产级实战案例

以下两个跨度极大的完整应用均在仓库 `examples/` 下，**100% 纯 `.ts` 编写，零 `.tsx`、零 `.html` 模板、零 `.css` 文件、零手写 `<style>` 标签**：

### 1. 简流 FlowBoard（`examples/flowboard`）—— Linear / 飞书项目级 B2B 敏捷协同工作台
涵盖 `@kanso/router` 多路由切换、四列看板跨列原生拖拽、每列独立局部状态（`ColumnQuickDraft.create()`）快捷建单、列表行内双击原地重命名与多选批量流转、`⌘K` 全局键盘命令面板、实时负载可视化与 `localStorage` 自动持久化。

<img src="./docs/assets/flowboard.png" alt="简流 FlowBoard — 100% 纯 TS Kanso 构建" width="100%" />

```bash
pnpm --filter @kanso/flowboard dev
```

### 2. 淘宝商城 PC 版还原（`examples/taobao`）—— 高信息密度 B2C 电商交易闭环
涵盖 `AbortSignal` 防竞态类目/搜索异步引擎、中文 IME 保护搜索胶囊、细粒度 $O(1)$ 秒杀倒计时、商品多规格 SKU 弹窗，以及实时联动的跨店满减算价引擎（`每满 ¥300 减 ¥40` + 88VIP 红包叠加 + DevTools 时间旅行）。

<img src="./docs/assets/taobao.png" alt="淘宝商城还原 — 100% 纯 TS Kanso 构建" width="100%" />

```bash
pnpm --filter @kanso/taobao dev
```

---

## 实测包体积红线与性能基准

### 核心包生产体积（`pnpm size`，CI 强校验）

| 包 / 入口 | 核心职责 | Gzip | Brotli |
| :--- | :--- | ---: | ---: |
| **`@kanso/core/runtime`** | **AOT 编译目标核心运行时（Push-Pull 信号、LIS `List`、中文 IME 保护、水合游标）** | **2.98 KB** | **2.74 KB** |
| `@kanso/core/model` | 脱离 DOM 的扁平状态图、`AbortSignal` 异步资源与 `.persist()` 持久化 | **1.97 KB** | **1.82 KB** |
| `@kanso/core/virtual` | 10 万行级模运算槽位池化虚拟列表（`VirtualList`） | **0.99 KB** | **0.89 KB** |
| `@kanso/router` | 类型安全信号路由（`:params` 自动推导、`lazy` 分割、`preload`、View Transitions） | **1.90 KB** | **1.70 KB** |
| `@kanso/devtools` | 实时状态图监控悬浮窗 + 多快照时间旅行回滚（Time-Travel） | **1.96 KB** | **1.66 KB** |
| `@kanso/testing` | 无 DOM 状态图测试底座 `testModel` + 零 `act()` 视图测试工具 `mountTest` | **0.88 KB** | **0.75 KB** |
| `@kanso/ssr` | 零依赖服务端渲染、并发安全 `renderSSRAsync`、流式输出与原地无损 `Island` 水合 | **4.15 KB** | **3.74 KB** |

### 可复现架构基准压测（`pnpm bench`，Node v26）

| 压测场景 | 实测数据 | 架构原因 |
| :--- | :--- | :--- |
| **1,000 格高频行情跳动（5% 变化：VDOM vs Kanso）** | **69.7 µs vs 418.9 µs（快 6.0×）** | $O(\Delta)$ 靶向直改 `Text.data` vs $O(N)$ 虚拟树比对 |
| **菱形信号无闪烁同步传播（100,000 次）** | **1,950,000+ ops/sec**（~0.51 µs/次） | `A → B, C → D` Push-Pull 单次精确收敛 |
| **100,000 行 `VirtualList` 首次挂载** | **1.97 ms**（仅创建 14 个池化 DOM 行） | 模运算固定槽位池复用 + GPU `translateY` |
| **100,000 行 `VirtualList` 大跨度滚动帧** | **74.9 µs / 帧** | 仅占 120Hz 单帧预算（8.33 ms）的不到 1% |
| **1,000 行列表内单行 $O(1)$ 靶向更新** | **69.4 µs / 次** | 行级 `ReactiveItem<T>` 代理跳过列表级 Diff |
| **1,000 行 LIS 整体倒序重排** | **3.88 ms** | 最长递增子序列 100% 复用既有 DOM 节点 |
| **`@kanso/ssr` 服务端 `renderToString` 吞吐** | **79,600+ 页/秒**（12.6 µs/页） | 极简服务端 DOM，零 `jsdom` 开销 |

---

## 快速上手

### 一键创建新项目（3 种落地切入模板）

既可以从零构建全新应用，也可以把 Kanso 编译为 `< 3 KB` 的标准 Web Component 直接嵌入现有的 React / Vue 老项目：

```bash
npx create-kanso my-app --template spa       # 多路由单页应用 + DevTools 时间旅行
npx create-kanso my-widget --template widget # < 3 KB 原生 Web Component 微件（零侵入嵌入任意 React/Vue 项目）
npx create-kanso my-edge --template ssr      # 边缘流式 SSR + 原地无损水合 Island
```

### 本地运行本仓库

```bash
git clone https://github.com/Jasper-Jiang01/kanso.git
cd kanso
pnpm install

pnpm --filter @kanso/flowboard dev # 启动「简流 FlowBoard」敏捷协同工作台 (http://localhost:5190)
pnpm --filter @kanso/taobao dev    # 启动「淘宝商城」完整实战还原案例 (http://localhost:5188)
pnpm dev                           # 启动 VDOM vs Kanso 同屏竞技场与 10 万行虚拟列表工作台

pnpm test                          # 运行全部 49 项单元、编译器、路由、SSR、HMR 测试套件
pnpm size                          # 测量并校验 < 3 KB 核心运行时体积红线
pnpm bench                         # 运行可复现架构性能压测
```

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
