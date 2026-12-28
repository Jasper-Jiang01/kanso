# Kanso（简素）v0.3

**Zero-JSX, Zero-HTML-Template, Compile-First Frontend Architecture.**

Kanso 是一套跳出 React / Vue / Angular 同质化范式的前端架构，围绕三个核心设计展开：

1. **纯 TypeScript 声明式布局原语**：用标准 `.ts` 链式原语（`Column`、`Row`、`Grid`、`Form`、`Text`、`Button`、`Input`、`Select`、`Checkbox`、`Dialog`、`Popover`、`VirtualList` 等）替代 JSX 与 HTML 模板，支持 `.hover()/.focus()` 伪类与 `.sm()/.md()/.lg()` 响应式断点，原生 TS IDE 100% 开箱即用。
2. **脱离 UI 的独立状态图（`model`）**：状态、惰性派生（`.derived`）、内建异步竞态取消（`.resource` + `AbortSignal`）、批处理动作（`.actions`）完全独立于组件树之外；天然支持**状态 100% 保留的 HMR 热更新**与 **`@kanso/devtools` 一键时间旅行回滚**。
3. **构建期静态蒸发 + 服务端局部岛屿水合**：基于 Rust 原生 `oxc-parser` 将静态布局树蒸发为原生 `<template>` 克隆指令与去重原子 CSS；配合 `@kanso/ssr` 实现零外部依赖服务端流式渲染与 `Island` 按可见性/首次交互懒激活。

详见 [ARCHITECTURE.md](./ARCHITECTURE.md)。

## 包结构与实测体积（`pnpm size`）

| 包 / 入口 | 职责 | Gzip | Brotli |
| :--- | :--- | ---: | ---: |
| `@kanso/core/runtime` | 编译目标核心运行时（Signal 环检测、`Catch` 错误边界、多节点 LIS `List`、中文 IME 保护） | **2.99 KB** | **2.75 KB** |
| `@kanso/core/model` | 脱离 DOM 的独立状态图与 `AbortSignal` 异步资源原语 | **1.64 KB** | **1.50 KB** |
| `@kanso/core/virtual` | 10 万行级模运算槽位池化虚拟滚动 `VirtualList` | **0.97 KB** | **0.86 KB** |
| `@kanso/router` | 类型安全信号路由（动态参数、Query、`lazy` 代码分割、`preload` 并行预取） | **1.83 KB** | **1.64 KB** |
| `@kanso/devtools` | 实时状态图监控面板 + 多快照时间旅行回滚（Time-Travel） | **1.96 KB** | **1.66 KB** |
| `@kanso/ssr` | 零依赖服务端渲染、`ReadableStream` 流式输出、防 XSS 状态注水与 `Island` 局部水合 | **3.46 KB** | **3.11 KB** |
| `@kanso/compiler` | 基于 `oxc-parser` 的静态降维编译器、高精度 SourceMap、防呆诊断与响应式原子 CSS | 构建期 | 构建期 |
| `@kanso/vite-plugin` | Vite 插件（增量原子 CSS 注入、状态保留 HMR、编译统计导出） | 构建期 | 构建期 |

## 实测基准压测（`pnpm bench`，Node v26）

| 压测项 | 实测耗时 / 吞吐量 | 说明 |
| :--- | :--- | :--- |
| **菱形信号同步传播（100,000 次）** | **1,920,000+ ops/sec**（~0.52 µs/次） | `A -> B, C -> D` 无闪烁单次收敛 |
| **AOT `<template>` 1,000 行首次挂载** | **~15.1 ms** | 克隆模板 + 2,000 个动态文本槽位绑定 |
| **1,000 行列表内 O(1) 单行更新** | **~70.6 µs / 次** | 不触发列表 Diff，仅更新目标文本节点 |
| **1,000 行 LIS 整体倒序重排** | **~4.7 ms** | 100% 复用原有 DOM 节点，零节点重建 |
| **100,000 行 `VirtualList` 首次挂载** | **~2.0 ms** | 10 万条数据仅创建 14 个池化 DOM 槽位 |
| **100,000 行 `VirtualList` 大跨度滚动** | **~85.6 µs / 帧** | 仅占用 120Hz 单帧预算（8.3ms）的 ~1% |
| **`@kanso/ssr` 服务端 `renderToString`** | **109,000+ pages/sec**（~9.2 µs/页） | 零 jsdom/happy-dom 外部运行时依赖 |

## 快速开始

```bash
pnpm install
pnpm dev        # 启动 Kanso 多路由工作台（含 10 万行虚拟列表 & 右下角 DevTools）
pnpm test       # 运行 7 个套件共 30 项单元/路由/SSR/编译器测试
pnpm typecheck  # 严格 TypeScript 类型检查
pnpm size       # 测量并校验运行时体积红线
pnpm bench      # 运行可复现架构性能基准压测
pnpm build      # 构建全部包标准 dist 产物与示例生产包
```
