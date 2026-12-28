# Kanso（简素）v0.2

**Zero-JSX, Zero-HTML-Template, Compile-First Frontend Architecture.**

Kanso 是一套跳出 React / Vue / Angular 同质化范式的前端架构，围绕三个核心设计展开：

1. **纯 TypeScript 声明式布局原语**：用标准 `.ts` 链式原语（`Column`、`Row`、`Grid`、`Form`、`Text`、`Button`、`Input`、`Select`、`Checkbox`、`Dialog`、`Popover` 等）替代 JSX 与 HTML 模板，支持 `.hover()/.focus()` 伪类与 `.sm()/.md()/.lg()` 响应式断点，原生 TS IDE 100% 开箱即用。
2. **脱离 UI 的独立状态图（`model`）**：状态、惰性派生（`.derived`）、内建异步竞态取消（`.resource` + `AbortSignal`）、批处理动作（`.actions`）独立于组件树之外；开发态修改视图自动享受**状态 100% 保留的 HMR 热更新**。
3. **构建期静态蒸发（AOT Static Lowering）**：基于 Rust 原生 `oxc-parser` 将静态布局树蒸发为原生 `<template>` 克隆指令与去重原子 CSS，支持高精度 SourceMap 与编译期未包裹响应式读取防呆诊断。

详见 [ARCHITECTURE.md](./ARCHITECTURE.md)。

## 包结构与实测体积

所有可发布包均产出标准 ESM `dist/*.js` + `.d.ts` + SourceMap，并由 GitHub Actions CI 守卫体积红线：

| 包 / 入口 | 职责 | Gzip | Brotli |
| :--- | :--- | ---: | ---: |
| `@kanso/core/runtime` | 编译目标运行时（含 Signal 环检测、`Catch` 错误边界、多节点 LIS `List`、中文 IME 保护） | **2.99 KB** | **2.75 KB** |
| `@kanso/core/model` | 脱离 DOM 的独立状态图与 `AbortSignal` 异步资源原语 | **1.64 KB** | **1.50 KB** |
| `@kanso/router` | 类型安全信号路由（动态参数、Query、`lazy` 代码分割、`preload` 并行预取） | **1.83 KB** | **1.64 KB** |
| `@kanso/compiler` | 基于 `oxc-parser` 的静态降维编译器、SourceMap、防呆诊断与响应式原子 CSS 提取 | 构建期 | 构建期 |
| `@kanso/vite-plugin` | Vite 插件（增量原子 CSS 注入、状态保留 HMR、编译统计导出） | 构建期 | 构建期 |

## 生产级特性一览

* **健壮性内核**：派生循环依赖检测、副作用死循环守卫、声明式 `Catch` 错误边界（支持一键恢复）、多节点 Fragment `List`。
* **表单与本地化**：原生 `FormData` 提交（`Form().onSubmit`）、中文拼音 IME 组合输入保护（`_input`）。
* **样式与主题**：亮/暗双模式（`toggleTheme`）与 `defineTheme` 品牌 Token 定制、构建期 `:hover/:focus/:active` 与 `@media` 断点提取。
* **原生无障碍浮层**：基于原生 `<dialog>` 与 Popover API 的 `Dialog` 和 `Popover`（自动管理 Esc、遮罩关闭、焦点回归与 `aria-expanded`）。
* **官方路由**：`@kanso/router` 支持同路由参数变化 `O(1)` 零重挂载更新与 `preload` 并行预取。

## 快速开始

```bash
pnpm install
pnpm dev        # 启动 Kanso 多路由交互工作台
pnpm test       # 运行全套单元、路由与编译器等价测试
pnpm typecheck  # 严格 TypeScript 类型检查
pnpm size       # 测量并校验运行时体积红线
pnpm build      # 构建全部包标准 dist 产物与示例生产包
```
