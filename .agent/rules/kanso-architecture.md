---
trigger: always_on
description: Kanso（简素）前端架构项目背景、核心定位与反同质化架构红线（所有代码演进必须严格遵守）
---

# Kanso（简素）项目背景与架构定位

## 1. 项目背景（Why Kanso Exists）

主流前端框架（React、Vue、Angular）在过去十余年的演进中，始终困在同一个三十年前的底层旧范式里：
1. **视图表达停留在“超文本文档时代”**：无论是 JSX（在 JS 中嵌 XML）还是 SFC 模板（在 HTML 中嵌指令），本质都是用嵌套尖括号标签（`<div>` 地狱）搭配割裂的 CSS 文件来拼装现代交互应用，并为此背负沉重的自定义语法解析器与专属 IDE 语言服务器（LSP）成本。
2. **业务状态被囚禁在“视觉组件树”中**：状态默认挂在 UI 节点上，导致业务稍复杂就陷入 Props 透传、`<Provider>` 套娃、闭包陈旧、`useEffect` 依赖失控与组件卸载丢状态，最终不得不外挂第三方状态库再把状态从 UI 树里“掏出来”。
3. **运行时替编译期和现代浏览器背负历史包袱**：虚拟 DOM Diff、Fiber 调度器、合成事件系统（SyntheticEvent）消耗了大量包体积与运行时内存。

**Kanso（简素）的使命**：彻底跳出 React / Vue / Angular 的同质化路线，构建一套**性能逼近浏览器物理上限、直觉像原生声明式 UI（SwiftUI / Elm-UI 级）、核心编译运行时始终小于 3 KB（gzip）**的全新一代前端架构。

---

## 2. 核心定位与三大架构支柱

1. **纯 TypeScript 空间声明式原语（Zero JSX, Zero HTML Templates）**
   - 界面即 100% 合法的标准 `.ts` 代码：通过语义化空间原语（`Column`、`Row`、`Stack`、`Grid`、`Form`、`Text`、`Button`、`Input` 等）与链式修饰器（`.gap()`、`.pad()`、`.surface()`、`.hover()`、`.md()`、`.onPress()`）直接表达结构、布局与样式。
   - **布局即结构**：零尖括号闭合噪音、零自定义文件后缀、100% 原生 TypeScript 类型推导与重构，零自定义 LSP 维护成本。

2. **独立状态图优先，视图只是无状态一次性投影（State-Graph First, View-as-Projection）**
   - **逻辑层（`model`）**：状态、惰性缓存派生（`.derived`）、内置 `AbortSignal` 竞态取消的异步状态机（`.resource`）、批处理状态迁移（`.actions`）全部生活在 **脱离 DOM 的 Push-Pull Glitch-free Signal 图**中，可直接在 Node 环境做纯逻辑单测。
   - **视图层（`view`）**：严格**只执行一次（Run-Once Setup）**，不持有业务状态、无生命周期配对心智、无闭包陈旧陷阱，仅负责把状态图节点点对点焊接到真实 DOM 槽位上。

3. **构建期静态蒸发 + 平台原生优先（AOT Abstraction Evaporation & Platform-First）**
   - **静态蒸发**：基于 Rust 原生 `oxc-parser` 在构建期将纯 TS 原语链折叠为浏览器原生 `<template>`（C++ 层 `cloneNode(true)`）与去重原子 CSS；仅对动态表达式生成精确路径（`_walk`）的 $O(1)$ 槽位绑定。
   - **Platform-First**：直接复用现代常青浏览器原生能力（原生 DOM 事件、`<dialog>`、Popover API、View Transitions API、Web Animations API、Custom Elements），绝不重造浏览器已有的轮子。

4. **Python 式的“说话式”代码美学（Pythonic Conversational & Self-Explanatory Style）**
   - **代码即人话，一眼读懂（Readability Counts）**：Kanso 的 API 设计与业务代码编写必须追求 **Python 式的“说话式”直觉表达**——扁平胜于嵌套（Flat is better than nested）、显式简洁胜于配置黑话、最小化符号与括号噪音。
   - **模型平铺直叙**：优先使用单一对象字面量的原生属性、`get` 派生计算与方法（`model({ qty: 1, get total() { return this.qty * 99 }, add() { this.qty++ } })`），无需多层 `.derived().derived().actions()` 回调嵌套。
   - **界面语义口语化**：
     - 条件与循环直接说人话：`When(cond, View, Fallback?)`、`For(items, item => ...)`（免写 `(x) => x.id` 样板与 `item()` 空括号）；
     - 空间与修饰词优先用自然语义词而非 CSS 字典黑话：`Row(Left, Spacer(), Right)` 或 `Row(Left, Right).between()`、`.middle()`、`.card()`、`.panel()`、`.pill()`、`.muted()`、`.primary()`、`.ghost()`、`.danger()`、`.success()`、`.strike()`、`.click(fn)`；
     - 编译期替人兜底机械劳动：动态槽位免手写 `() =>` 包裹，所有口语化糖在构建期 100% 蒸发为零运行时开销。

---

## 3. 架构演进铁律（严禁抄袭 React 同质化设计）

任何与 React / Vue 的对比仅用于**查漏补缺工程场景（如 SSR、错误隔离、测试、HMR、作用域通信）**，在设计解法时**严禁照搬 React 范式**：

- **严禁把状态塞回视图组件**：绝不引入 `useState`、`useReducer`、`useEffect` 或任何要求“组件函数反复重执行”的 Hooks 机制。
- **严禁引入 `<Context.Provider>` 标签套娃**：跨层级局部模型/配置共享必须通过 `Owner` 所有权树上的词法作用域函数（`createToken` + `provide(token, value)` + `inject(token)`）直接完成，**零额外包装节点、零消费端重渲染**。
- **严禁引入虚拟 DOM、Fiber 或合成事件层**：更新复杂度必须保持 $O(\Delta)$（仅与实际变化的数据槽位相关，与页面总节点数无关）。
- **严禁破坏 SSR 的细粒度本质**：SSR 水合应走**基于确定性模板路径的原地无损 DOM 接管（In-Place Slot Hydration）与交互事件重放**，而非全量 VDOM 树比对或暴力清空 `innerHTML`。
- **死守轻量红线**：`@kanso/core/runtime`（AOT 编译目标核心运行时）gzip 体积必须严格保持在 **`< 3 KB`（3,072 Bytes）** 以内；进阶能力（如 `VirtualList`、`Dialog/Popover`、`Router`、`SSR`、`DevTools`、`Testing`）必须保持独立入口或 100% 可 Tree-shake。
