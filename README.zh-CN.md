[English](./README.md) | **简体中文**

# Kanso（简素）v0.5

**Zero-JSX, Zero-HTML-Template, AI-Native & Compile-First Frontend Architecture.**

Kanso 是一套彻底跳出 React / Vue / Angular 三十年“标签模板 + 组件树囚禁状态 + 虚拟 DOM”同质化旧范式的前端架构，围绕三个核心设计展开：

1. **纯 TypeScript 声明式空间原语**：用标准 `.ts` 空间原语（`Column`、`Row`、`Grid`、`Form`、`Text`、`Button`、`Input`、`Select`、`Checkbox`、`Dialog`、`Popover`、`Portal`、`VirtualList` 等）替代 JSX 与 HTML 模板；支持变长直传子节点（`Row({ gap: 8 }, child1, child2)`）、编译期自动响应式包裹（`Text(m.count)` 免手写 `() =>`）、列表项属性直读（`item.title`）、`.hover()/.focus()` 伪类、`.sm()/.md()/.lg()` 响应式断点、全属性强类型 `.css({...})` 逃生舱与原生退场过渡（`onExit` / `withViewTransition`），原生 TS IDE 100% 开箱即用。
2. **脱离 UI 的独立状态图（`model`）与词法作用域共享**：状态、惰性派生（`.derived`）、内建异步竞态取消（`.resource` + `AbortSignal`）完全独立于组件树之外；通过 `createToken / provide / inject` 在 `Owner` 树共享局部依赖（零 `<Provider>` 标签套娃），天然支持**模型与局部作用域状态 100% 保留的 HMR** 与 **`@kanso/devtools` 时间旅行回滚**。
3. **构建期静态蒸发 + 并发安全原地无损水合 SSR**：基于 Rust 原生 `oxc-parser` 将静态布局树蒸发为原生 `<template>` 克隆指令与去重原子 CSS；配合 `@kanso/ssr` 实现零外部依赖流式渲染、`AsyncLocalStorage` 并发请求隔离的 `renderSSRAsync`，以及 `Island` **原地无损 DOM 接管水合（保留节点引用、焦点与首次点击事件）**。

详见 [ARCHITECTURE.md](./ARCHITECTURE.md)、架构定位与红线 [.agent/rules/kanso-architecture.md](./.agent/rules/kanso-architecture.md) 与 AI 编码规范 [llms.txt](./llms.txt)。

## 包结构与实测体积（`pnpm size`）

| 包 / 入口 | 职责 | Gzip | Brotli |
| :--- | :--- | ---: | ---: |
| `@kanso/core/runtime` | 编译目标核心运行时（Push-Pull Signal、多节点 LIS `List`、中文 IME 保护、原地水合游标） | **2.99 KB** | **2.75 KB** |
| `@kanso/core/model` | 脱离 DOM 的独立状态图与 `AbortSignal` 异步资源原语 | **1.64 KB** | **1.50 KB** |
| `@kanso/core/virtual` | 10 万行级模运算槽位池化虚拟滚动 `VirtualList` | **0.97 KB** | **0.86 KB** |
| `@kanso/router` | 类型安全信号路由（动态参数、Query、`lazy` 代码分割、`preload` 并行预取、View Transitions） | **1.90 KB** | **1.70 KB** |
| `@kanso/devtools` | 实时状态图监控面板 + 多快照时间旅行回滚（Time-Travel） | **1.96 KB** | **1.66 KB** |
| `@kanso/testing` | 无 DOM 状态图测试底座 `testModel` + 零 `act()` 空间视图测试工具 `mountTest` | **~1.4 KB** | **~1.2 KB** |
| `@kanso/ssr` | 零依赖服务端渲染、并发隔离 `renderSSRAsync`、`ReadableStream` 流式输出与原地无损 `Island` 水合 | **4.15 KB** | **3.74 KB** |
| `@kanso/compiler` | 基于 `oxc-parser` 的静态降维编译器、高精度 SourceMap、防呆诊断与响应式原子 CSS | 构建期 | 构建期 |
| `@kanso/vite-plugin` | Vite 插件（增量原子 CSS 注入、模型与视图状态保留 HMR、编译统计导出） | 构建期 | 构建期 |
| `create-kanso` | 官方一键脚手架（支持 `spa`、`widget` 3KB 嵌入式 Web Component、`ssr` 边缘岛屿模板） | CLI | CLI |

## 实测基准压测（`pnpm bench`，Node v26）

| 压测项 | 实测耗时 / 吞吐量 | 说明 |
| :--- | :--- | :--- |
| **菱形信号同步传播（100,000 次）** | **1,875,000+ ops/sec**（~0.53 µs/次） | `A -> B, C -> D` 无闪烁单次收敛 |
| **AOT `<template>` 1,000 行首次挂载** | **~14.7 ms** | 克隆模板 + 2,000 个动态文本槽位绑定 |
| **1,000 行列表内 $O(1)$ 单行更新** | **~71.7 µs / 次** | 不触发列表 Diff，仅更新目标文本节点 |
| **1,000 行 LIS 整体倒序重排** | **~3.6 ms** | 100% 复用原有 DOM 节点，零节点重建 |
| **100,000 行 `VirtualList` 首次挂载** | **~2.2 ms** | 10 万条数据仅创建 14 个池化 DOM 槽位 |
| **100,000 行 `VirtualList` 大跨度滚动** | **~86.5 µs / 帧** | 仅占用 120Hz 单帧预算（8.3ms）的 ~1% |
| **`@kanso/ssr` 服务端 `renderToString`** | **~89,000+ pages/sec**（~11 µs/页） | 零 `jsdom` / `happy-dom` 外部运行时依赖 |
| **1,000 格高频行情（5% 跳动：VDOM vs Kanso）** | **84.7 µs vs 422.1 µs（快 5.0×）** | 随页面规模增长，Kanso 保持 $O(\Delta)$ 恒定耗时 |

## AI 原生开发与一键脚手架

* **AI 零幻觉规范与架构护栏**：内置 [.agent/rules/kanso-architecture.md](./.agent/rules/kanso-architecture.md)、[.agent/skills/kanso/SKILL.md](./.agent/skills/kanso/SKILL.md) 与 [llms.txt](./llms.txt)，固化差异化架构定位，让 AI Coding Agent 一次性生成纯正 Kanso 代码与无 DOM 逻辑单测。
* **创建新项目（3 种突破口模板）**：
  ```bash
  npx create-kanso my-app --template spa       # 多路由 SPA + DevTools
  npx create-kanso my-widget --template widget # < 3KB Web Component 微件（可嵌入任意 React/Vue 项目）
  npx create-kanso my-edge --template ssr      # 边缘流式 SSR + 原地无损水合 Island
  ```

## 快速开始

```bash
pnpm install
pnpm dev        # 启动交互工作台（含 #/arena VDOM vs Kanso 同屏竞技场、10 万行虚拟列表 & DevTools）
pnpm --filter @kanso/taobao dev    # 启动淘宝 PC 商城完整实战还原案例（B2C 电商 · 零 JSX / 零 CSS 文件）
pnpm --filter @kanso/flowboard dev # 启动简流 FlowBoard 敏捷研发协同工作台（B2B 多路由 · 看板拖拽 · 行内双击编辑 · ⌘K · 自动持久化）
pnpm test       # 运行全部单元/路由/SSR/HMR/Testing/脚手架测试套件
pnpm typecheck  # 严格 TypeScript 类型检查
pnpm size       # 测量并校验运行时体积红线
pnpm bench      # 运行可复现架构性能基准压测（含 VDOM vs Kanso 正面对决）
pnpm build      # 构建全部包标准 dist 产物与示例生产包
```

## 开源协议

[MIT](./LICENSE)
