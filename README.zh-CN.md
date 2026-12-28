[English](./README.md) | **简体中文**

# Kanso（简素）

**Zero-JSX, Zero-HTML-Template, Compile-First Frontend Architecture.**

Kanso 是一套跳出 React / Vue / Angular 同质化范式的实验性前端架构原型，围绕三个核心设计展开：

1. **纯 TypeScript 声明式布局原语**：用标准 `.ts` 链式原语（`Column`、`Row`、`Stack`、`Grid`、`Box`、`Text`、`Button`、`Input`、`Badge`、`Image`、`Divider`）替代 JSX 与 HTML 模板，原生 TS IDE 100% 开箱即用。
2. **脱离 UI 的独立状态图（`model`）**：状态、惰性派生（`.derived`）、内建异步竞态取消（`.resource` + `AbortSignal`）、批处理动作（`.actions`）全部独立于组件树之外，视图只做一次装配与纯投影。
3. **构建期静态蒸发（AOT Static Lowering）**：基于 Rust 原生 `oxc-parser` 解析纯 TS AST，将静态布局树蒸发为原生 `<template>` 克隆指令，将样式修饰器提取为去重原子 CSS，仅对动态槽位生成 `O(1)` 细粒度 Signal 绑定。

详见 [ARCHITECTURE.md](./ARCHITECTURE.md)。

## 示例

```ts
import { model, view, Column, Row, Text, Button, Match } from '@kanso/core';

// 1. 独立状态图：脱离 DOM、可直接单测、无 Props 透传
const ProfileModel = model({ userId: 1 })
  .derived((s) => ({
    title: () => `用户 #${s.userId}`,
  }))
  .resource('user', (s) => s.userId, (id, { signal }) =>
    fetch(`/api/users/${id}`, { signal }).then((r) => r.json())
  )
  .actions((s) => ({
    next: () => {
      s.userId++;
    },
  }));

// 2. 纯投影视图：零 JSX、零 HTML 模板、只执行一次
export const ProfileView = view(ProfileModel, (m) =>
  Column({ gap: 12, pad: 20 })
    .surface('card')
    .children(
      Text(() => m.title).heading(2),
      Match(m.user, {
        loading: () => Text('加载中...').tone('muted'),
        error: (e) => Text(e.message).tone('danger'),
        ready: (u) =>
          Row({ gap: 10, align: 'center' }).children(
            Text(u.name).bold(),
            Text(u.role).tone('muted')
          ),
      }),
      Button('下一个').variant('primary').onPress(m.next)
    )
);
```

## 包结构

| 包 | 职责 |
| :--- | :--- |
| `@kanso/core` | Push-Pull Glitch-free Signal 内核、`model`、`Match`、`List`（LIS）、`defineElement` 与未编译兜底原语 |
| `@kanso/core/runtime` | 面向 AOT 编译产物的极简运行时（**< 3KB gzipped**） |
| `@kanso/core/model` | 脱离 DOM 的独立状态图与异步资源原语 |
| `@kanso/compiler` | 基于 `oxc-parser` 的静态降维编译器与原子 CSS 生成器 |
| `@kanso/vite-plugin` | Vite 插件，自动注入 `virtual:kanso.css` 与 `virtual:kanso-stats` |
| `@kanso/demo` | 零 JSX、零手写 CSS 的交互式工作台示例 |

## 体积表现

| 入口 | Raw | Gzip | Brotli |
| :--- | ---: | ---: | ---: |
| `@kanso/core/runtime` | 5,694 B | **2,639 B (2.58 KB)** | **2,408 B (2.35 KB)** |
| `@kanso/core/model` | 3,208 B | 1,526 B (1.49 KB) | 1,398 B (1.37 KB) |
| `@kanso/core`（含兜底原语） | 16,673 B | 5,957 B (5.82 KB) | 5,368 B (5.24 KB) |

## 快速开始

```bash
pnpm install
pnpm dev       # 启动 Kanso 交互工作台
pnpm test      # 运行单元与编译等价测试（Vitest + happy-dom）
pnpm typecheck # 严格 TypeScript 类型检查
pnpm size      # 测量 raw / gzip / brotli 运行时体积
pnpm build     # 构建全部包与示例生产产物
```
