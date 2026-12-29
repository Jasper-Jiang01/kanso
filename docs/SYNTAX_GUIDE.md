# Kanso 官方语法与开发指南

欢迎阅读 Kanso 官方文档。本指南按由浅入深的顺序系统介绍 Kanso 的核心语法、状态图模型、编译期优化机制与工程化API。完成本指南后，你将能够独立构建高性能、类型安全的纯 TypeScript 前端应用。

> **本章导览**
> - 如何通过空间原语（Spatial Primitives）声明与组合 UI 结构
> - 如何使用修饰符链（Modifier Chains）与原子化编译机制编写零运行时样式
> - 如何使用脱离视图树的 `model()` 管理状态、派生计算、表单校验与异步资源
> - 条件分支（`When` / `Match`）与细粒度列表渲染（`For` / `VirtualList`）的更新机制
> - 如何通过 `.use()` 指令桥、依赖注入与生命周期钩子连接外部 DOM 生态

---

## 目录

1. [快速入门（Quick Start）](#1-快速入门quick-start)
2. [描述 UI（Describing the UI）](#2-描述-uidescribing-the-ui)
   - [2.1 空间布局原语与组合](#21-空间布局原语与组合)
   - [2.2 样式系统与编译期原子化](#22-样式系统与编译期原子化)
   - [2.3 条件渲染：`When` 与 `Match`](#23-条件渲染when-与-match)
   - [2.4 列表渲染：`For` 与虚拟滚动](#24-列表渲染for-与虚拟滚动)
   - [2.5 组件拆分与静态内联](#25-组件拆分与静态内联)
3. [状态管理（Managing State）](#3-状态管理managing-state)
   - [3.1 独立状态图 `model()`](#31-独立状态图-model)
   - [3.2 深层响应式变更与局部实例 `.create()`](#32-深层响应式变更与局部实例-create)
   - [3.3 声明式表单校验 `.validate()` 与持久化 `.persist()`](#33-声明式表单校验-validate-与持久化-persist)
   - [3.4 异步资源与竞态取消 `.resource()`](#34-异步资源与竞态取消-resource)
4. [添加交互（Adding Interactivity）](#4-添加交互adding-interactivity)
   - [4.1 事件处理与委托机制](#41-事件处理与委托机制)
   - [4.2 受控表单控件与 IME 输入保护](#42-受控表单控件与-ime-输入保护)
   - [4.3 原生拖放交互](#43-原生拖放交互)
5. [逃生舱与工程化扩展（Escape Hatches & Scaling Up）](#5-逃生舱与工程化扩展escape-hatches--scaling-up)
   - [5.1 词法作用域依赖注入：`createToken` / `provide` / `inject`](#51-词法作用域依赖注入createtoken--provide--inject)
   - [5.2 原生 DOM 指令桥 `.use()` 与节点引用 `.ref()`](#52-原生-dom-指令桥-use-与节点引用-ref)
   - [5.3 副作用清理、退场协同与错误边界](#53-副作用清理退场协同与错误边界)
   - [5.4 官方无头组件库、路由、SSR 与测试](#54-官方无头组件库路由ssr-与测试)
6. [核心 API 速查表（API Reference Summary）](#6-核心-api-速查表api-reference-summary)

---

## 1. 快速入门（Quick Start）

Kanso 应用完全使用标准 TypeScript（`.ts`）编写，不依赖 JSX、HTML 模板或独立的 `.css` 文件。每个应用由两部分组成：**状态图（`model`）** 与 **视图投影（`view`）**。

```ts
import { Badge, Button, Column, Row, Spacer, Text, model, mount, view } from '@kanso/core';

// 1. 定义独立于 DOM 的状态图
export const CounterModel = model({
  count: 0,
  get doubled(): number {
    return this.count * 2;
  },
  increment() {
    this.count += 1;
  },
});

// 2. 声明视图投影（该函数在挂载时仅执行一次）
export const CounterApp = view(CounterModel, (m) =>
  Column(
    { gap: 12, pad: 20 },
    Row(
      Text('计数器示例').heading(2),
      Spacer(),
      Badge(`双倍值: ${m.doubled}`).pill().primary()
    ).middle(),
    Text(`当前数值: ${m.count}`).font(16).bold(),
    Button('增加').primary().click(m.increment)
  )
    .card()
    .maxWidth(420)
    .center()
);

// 3. 将视图挂载到宿主 DOM 容器
mount(CounterApp, document.getElementById('app')!);
```

> [!NOTE]
> **深入理解：单次执行（Run-Once）执行模型**
> 与虚拟 DOM 框架不同，`view()` 传入的构建函数在组件生命周期内**仅执行一次**。在构建期，`@kanso/compiler`（基于 Rust `oxc-parser`）会将静态视图树编译为原生 `<template>` 克隆指令，并将 `m.count`、`m.doubled` 等动态表达式编译为精确指向对应 DOM 文本或属性节点的 $O(1)$ 信号订阅。状态更新时不会重新执行视图函数，也不会进行整树比对。

---

## 2. 描述 UI（Describing the UI）

### 2.1 空间布局原语与组合

Kanso 使用语义化的空间容器替代通用的 `<div>` 嵌套，直接在结构层表达弹性与网格排布意图。

#### 布局容器

| 原语 | 布局语义 | 支持的 `LayoutOptions` 字段 |
| :--- | :--- | :--- |
| `Column(opts?, ...children)` | 纵向弹性容器（`flex-direction: column`） | `gap`, `pad`, `align`, `justify`, `wrap` |
| `Row(opts?, ...children)` | 横向弹性容器（`flex-direction: row`） | `gap`, `pad`, `align`, `justify`, `wrap` |
| `Grid(opts?, ...children)` | 二维网格容器（`display: grid`） | `cols`（列数或轨道模板字符串）, `gap`, `pad`, `align` |
| `Stack(opts?, ...children)` | 层叠容器（子元素共享同一网格区域 `1 / 1`） | `pad`, `align`, `justify` |
| `Box(opts?, ...children)` | 通用块级容器 | `pad` |
| `Spacer()` | 自适应弹性占位节点（`flex-grow: 1`） | — |
| `Divider()` | 水平分割线（`<hr>`） | — |

容器原语支持**变长参数直接传入子节点**，也支持在修饰符链末尾调用 `.children(...nodes)`：

```ts
// 方式一：变长参数（推荐用于结构紧凑的布局）
const HeaderBar = () =>
  Row(
    { pad: 16 },
    Text('Workspace').heading(3),
    Spacer(),
    Button('新建项目').primary()
  ).middle();

// 方式二：链式 .children()（适用于容器本身带有较多修饰符的场景）
const CardSection = () =>
  Column({ gap: 12 })
    .card()
    .pad(20)
    .maxWidth(640)
    .children(
      Text('概览').heading(2),
      Divider(),
      Text('所有模块运行正常。').muted()
    );
```

#### 基础内容原语与语义标签转换

- **文本与标识**：`Text(content)`（默认渲染 `<p>`，调用 `.heading(1 | 2 | 3)` 时转换为 `<h1>`–`<h3>`）、`Badge(content)`（`<span>`）、`Label(content?)`（`<label>`）。
- **媒体与操作**：`Image(src).alt(text)`（`<img>`）、`Button(label?)`（默认声明 `type="button"` 的 `<button>`）。
- **HTML 语义标签指定**：任意 `ViewBuilder` 均可调用 `.as(tagName)` 更改底层渲染的真实 DOM 标签（例如 `.as('nav')`、`.as('main')`、`.as('section')`、`.as('canvas')`）。

---

### 2.2 样式系统与编译期原子化

Kanso 采用三层样式表达机制。所有静态修饰符在构建期由 `@kanso/compiler` 提取为去重的原子 CSS 规则（生产构建默认启用 `_k0, _k1` 短哈希类名压缩），客户端运行时开销为零。

#### 第一层：尺寸、对齐与设计令牌修饰符

```ts
Row(
  Badge('PRO').pill().primary(),
  Text('¥299').font(20).bold().mono().tabular(),
  Text('¥499').font(13).muted().strike()
)
  .between()   // 等价于 .align('center').justify('between')
  .card()      // 应用 surface('card') 主题表面令牌
  .padX(16)
  .padY(12)
  .radius(12)
```

常用基础修饰符分类：
- **空间与尺寸**：`.gap(n)`、`.pad(n)`、`.padX(n)`、`.padY(n)`、`.width(v)`、`.height(v)`、`.size(v)`（同时设置宽高）、`.maxWidth(v)`、`.maxHeight(v)`、`.fullWidth()`、`.fullHeight()`、`.grow()`、`.shrink(n)`、`.scrollY()`、`.overflowHidden()`、`.sticky(top?)`。
- **对齐与定位**：`.align('start' | 'center' | 'end' | 'stretch')`、`.justify('start' | 'center' | 'end' | 'between')`、`.middle()`、`.between()`、`.center()`（水平 `margin: auto`）。
- **视觉令牌**：`.surface('card' | 'panel' | 'subtle' | 'elevated')`（快捷别名 `.card()`、`.panel()`）、`.tone('default' | 'muted' | 'primary' | 'danger' | 'success')`、`.variant('primary' | 'secondary' | 'ghost' | 'danger')`、`.bg(color)`、`.color(color)`、`.border(value?)`、`.radius(n)`、`.pill()`、`.shadow(value)`、`.opacity(n)`。
- **排版**：`.font(px)`、`.bold()`、`.mono()`、`.tabular()`（`font-variant-numeric: tabular-nums`）、`.strike()`、`.underline()`、`.clamp(lines)`（多行文本省略截断）。

#### 第二层：交互伪类、暗黑主题、断点、容器查询与关键帧动画

```ts
import { Column, Grid, Text, keyframes } from '@kanso/core';

// 声明去重的 @keyframes 规则并返回动画名称
const fadeIn = keyframes('fadeIn', {
  from: { opacity: 0, translateY: 4 },
  to: { opacity: 1, translateY: 0 },
});

export const MetricGrid = () =>
  Column(
    Grid(
      { cols: 1, gap: 12 },
      Column({ gap: 6, pad: 16 }, Text('吞吐量').muted(), Text('12.4k/s').bold())
        .card()
        .animate(`${fadeIn} 200ms ease-out`)
        .hover({ translateY: -2, borderColor: 'var(--k-primary)' })
        .dark({ bg: '#0f172a', fg: '#f8fafc', borderColor: '#334155' })
    )
      .md({ cols: 2, gap: 16 })      // 视口媒体查询：@media (min-width: 768px)
      .cq(480, { cols: 2, gap: 16 }) // 容器查询：@container (min-width: 480px)
  ).container();                     // 将外层容器声明为 container-type: inline-size
```

> **全局主题控制**：可通过 `@kanso/core` 导出的 `getTheme()`、`setTheme('light' | 'dark')`、`toggleTheme()` 切换主题状态（同步更新 `<html data-kanso-theme="...">`），或通过 `defineTheme({ light, dark })` 覆盖默认 CSS 变量令牌。

#### 第三层：全量类型安全 CSS 逃生舱 `.css()`

当布局需要特殊定位、滤镜或 CSS 自定义属性时，使用 `.css(styles)`。静态字面量属性会在编译期提取为原子 CSS 类；包含模型或信号的动态表达式会自动编译为细粒度 `_style()` 绑定：

```ts
Box(Text('浮动工具栏'))
  .padX(14)
  .padY(8)
  .card()
  .css({
    position: 'fixed',
    right: 24,
    bottom: m.toolbarOffset, // 动态响应式绑定
    backdropFilter: 'blur(10px)',
    zIndex: 50,
    '--toolbar-accent': '#6366f1',
  })
```

> [!WARNING]
> **常见误区：不要向静态布局修饰符传入动态状态**
> `.pad()`、`.gap()`、`.width()` 等几何修饰符仅接收编译期静态常量，以保证零运行时 CSS 提取。如果向 `.pad(m.dynamicPad)` 传入动态模型属性，编译器会发出诊断警告。确需动态计算的几何样式，请统一写入 `.css({ padding: m.dynamicPad })`。

---

### 2.3 条件渲染：`When` 与 `Match`

Kanso 提供两个声明式条件控制原语。条件切换时，失活分支对应的内部信号订阅与 `onCleanup` 钩子会自动销毁。

#### 布尔条件分支：`When(condition, thenView, elseView?)`

```ts
// 单分支渲染
When(m.isAdmin, Badge('管理员').primary())

// 双分支切换
When(
  m.items.length > 0,
  () => ItemTable(m),
  () => Text('暂无数据').muted()
)
```

#### 异步资源多态匹配：`Match(resource, branches)`

专门用于消费 `model().resource(...)` 返回的异步状态机（`loading | error | ready`）：

```ts
Match(m.userProfile, {
  loading: () => Text('正在加载用户信息...').muted(),
  error: (err) => Row(
    Text(`加载失败: ${err.message}`).danger(),
    Button('重试').ghost().click(() => m.userProfile.refetch())
  ).middle(),
  ready: (user) => Text(`${user.name} (${user.role})`).bold(),
})
```

---

### 2.4 列表渲染：`For` 与虚拟滚动

#### 细粒度键值列表：`For(items, by?, renderItem)`

`For` 基于最长递增子序列（LIS）算法最小化 DOM 移动次数，并为每一行提供 `ReactiveItem<T>` 代理：

```ts
// 默认自动读取元素的 `id` 或 `key` 字段作为唯一键
For(m.tasks, (task, index) =>
  Row(
    Text(`#${index() + 1}`).mono().muted(),
    Text(task.title).bold(),
    Spacer(),
    Badge(task.done ? '已完成' : '进行中').tone(task.done ? 'success' : 'muted')
  )
    .panel()
    .pad(12)
    .middle()
)

// 若数据主键为其他字段名（如 'code'），可通过第二参数显式指定：
For(m.regions, 'code', (region) => Text(region.label))
```

> [!NOTE]
> **深入理解：行级 $O(1)$ 更新机制**
> 在 `For` 回调内部直接读取 `task.title` 或 `task.done` 时，订阅粒度精确到**当前行的该字段**。当列表中某一项的属性发生变化时，仅更新该行对应的单个 DOM 节点，`renderItem` 回调不会重新执行，也不会触发其余行的比对。

#### 大规模数据虚拟列表：`VirtualList` 与 `DynamicVirtualList`

当列表规模达到数千至十万行时，应使用槽位池化虚拟滚动容器，将真实 DOM 节点数量恒定限制在可视窗口范围内：

```ts
import { Text, VirtualList } from '@kanso/core';
import { DynamicVirtualList } from '@kanso/ui';

// 1. 固定行高场景（模运算固定槽位池复用，滚动过程零 DOM 创建/销毁）
VirtualList({
  items: m.logs,
  itemHeight: 32,
  height: 400,
  overscan: 4,
  renderItem: (log) => Text(log.message).mono().font(12),
});

// 2. 不定高动态内容场景（基于 O(log N) Fenwick 树前缀和缓存 + ResizeObserver 自动测量）
DynamicVirtualList({
  items: m.comments,
  estimatedItemHeight: 64,
  height: 480,
  renderItem: (comment) => Text(comment.body).pad(12),
});
```

---

### 2.5 组件拆分与静态内联

在 Kanso 中，组件即返回 `Renderable` 的标准 TypeScript 函数：

```ts
// 无参纯静态组件：编译期将直接内联融合至父组件的 <template> 字符串中，零运行时调用开销
const StatusLegend = () =>
  Row({ gap: 8 }, Badge('正常').success(), Badge('告警').danger()).middle();

// 参数化组件：动态属性使用函数 getter 传递以保持细粒度响应性
interface MetricCardProps {
  label: string;
  value: () => string;
}

export function MetricCard(props: MetricCardProps) {
  return Column(
    { gap: 4, pad: 16 },
    Text(props.label).font(12).muted(),
    Text(props.value).font(24).bold().mono().tabular()
  ).card();
}
```

---

## 3. 状态管理（Managing State）

### 3.1 独立状态图 `model()`

`model(init)` 用于构建与视图解耦的响应式状态图。它基于四态（`CLEAN / CHECK / DIRTY / COMPUTING`）Push-Pull 信号内核，天然免疫菱形依赖中间态闪烁（Glitch-Free）。

一个扁平 `model` 定义包含三类成员：
1. **数据字段**：转换为可读写的响应式信号（`Signal`）。
2. **原生 `get` 访问器**：转换为按需惰性求值并带缓存的派生信号（`Derived`），各 getter 之间可按任意声明顺序互相通过 `this` 引用。
3. **方法**：自动绑定 `this` 上下文，并自动包裹在 `batch()` 事务中（同一方法内的多次字段写入仅触发一次下游合并更新）。

```ts
import { model } from '@kanso/core';

export const OrderModel = model({
  unitPrice: 120,
  quantity: 2,
  discountRate: 0.9,

  get subtotal(): number {
    return this.unitPrice * this.quantity;
  },
  get finalAmount(): number {
    return Math.round(this.subtotal * this.discountRate);
  },

  setQuantity(next: number) {
    this.quantity = Math.max(1, next);
  },
  applyFlashDiscount() {
    // 同一事务内修改多个字段，下游订阅仅收敛执行一次
    this.quantity += 1;
    this.discountRate = 0.8;
  },
});
```

---

### 3.2 深层响应式变更与局部实例 `.create()`

#### 深层直接变更（Lazy Deep Proxy）

`model` 对嵌套对象与数组采用基于 `WeakMap` 的按需惰性代理。你可以直接修改深层属性或调用数组变更方法（`push`、`pop`、`shift`、`unshift`、`splice`、`sort`、`reverse`），无需手动构造不可变浅拷贝：

```ts
export const BoardModel = model({
  profile: { owner: 'Lin', department: 'Platform' },
  todos: [{ id: 1, title: '完成编译器单测', done: false }],

  renameOwner(name: string) {
    // 仅唤醒订阅了 profile.owner 的节点，不会触发 todos 相关订阅
    this.profile.owner = name;
  },
  addTodo(title: string) {
    this.todos.push({ id: Date.now(), title, done: false });
  },
  toggleTodo(index: number) {
    this.todos[index].done = !this.todos[index].done;
  },
});
```

#### 组件级隔离实例：`.create(overrides?)`

每一个 `model()` 返回值既可直接作为全局单例使用，也可作为**蓝图（Blueprint）**调用 `.create()` 生成状态完全隔离的局部实例（常用于多实例表单、看板分列草稿或并行单元测试）：

```ts
const DraftBlueprint = model({
  content: '',
  setContent(v: string) {
    this.content = v;
  },
  reset() {
    this.content = '';
  },
});

// 在视图函数内创建组件私有的局部状态实例（初始值自动深拷贝隔离）
function CommentEditor(initialText = '') {
  const localDraft = DraftBlueprint.create({ content: initialText });
  return Input().value(() => localDraft.content).onInput(localDraft.setContent);
}
```

---

### 3.3 声明式表单校验 `.validate()` 与持久化 `.persist()`

#### 表单校验：`.validate(rules)`

`.validate()` 为模型扩展响应式校验状态与辅助方法：
- `errors`：各字段实时校验结果对象（合法时为空字符串 `''`）；
- `touched`：字段触碰状态表；
- `isValid`：布尔派生属性，所有规则均通过时为 `true`；
- `errorOf(field)`：**仅当字段已被 `touch` 且不合法时**返回错误消息（避免表单初次渲染时出现满屏错误提示）；
- `touch(field?)`：标记单个或全部字段为已触碰，无参调用时返回当前 `isValid` 布尔值；
- `resetValidation()`：清除所有字段的 `touched` 状态。

```ts
export const AccountForm = model({
  email: '',
  age: 18,
  setEmail(v: string) {
    this.email = v;
    AccountForm.touch('email');
  },
  submit() {
    if (!AccountForm.touch()) return;
    // 执行提交逻辑...
  },
}).validate({
  email: (v) => (v.includes('@') ? null : '请输入有效的邮箱地址'),
  age: (v) => (v >= 18 ? null : '注册用户需年满 18 周岁'),
});
```

#### 本地存储同步：`.persist(key, options?)`

一行代码实现模型可写字段与 `localStorage` 的初始化水合与响应式自动持久化（在 Node/Edge SSR 环境下自动安全降级）：

```ts
export const WorkspacePrefs = model({
  theme: 'dark',
  sidebarWidth: 240,
  ephemeralQuery: '',
}).persist('workspace-prefs-v1', {
  pick: ['theme', 'sidebarWidth'], // 仅持久化白名单字段
});
```

---

### 3.4 异步资源与竞态取消 `.resource()`

使用 `.resource(name, sourceFn, fetcher)` 声明依赖响应式参数的异步数据流。每当 `sourceFn` 的返回值变化时，Kanso 会自动触发上一次未完成请求的 `AbortSignal`，从架构层根除异步竞态覆盖问题：

```ts
export const PackageSearch = model({
  query: 'kanso',
  setQuery(q: string) {
    this.query = q;
  },
}).resource(
  'results',
  (s) => s.query,
  async (query, { signal }) => {
    const response = await fetch(`/api/packages?q=${encodeURIComponent(query)}`, { signal });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return response.json() as Promise<Array<{ name: string; version: string }>>;
  }
);
```

生成的资源属性（如 `PackageSearch.results`）包含 `{ status: 'loading' | 'error' | 'ready', data, error, refetch() }`，可直接配合 `Match()` 渲染。

---

## 4. 添加交互（Adding Interactivity）

### 4.1 事件处理与委托机制

- **点击与指针事件**：`.click(handler)`（等价于 `.onPress(handler)`，底层采用文档级单监听器冒泡委托，大幅降低大列表挂载内存开销）、`.dblclick(handler)`。
- **键盘与焦点事件**：`.onKeyDown(handler)`、`.onFocus(handler)`、`.onBlur(handler)`。
- **通用 DOM 事件**：`.on(eventName, handler)` 支持绑定任意标准或自定义 DOM 事件（具备完整的 `HTMLElementEventMap` 类型推导），并在所属 `Owner` 卸载时自动移除监听器。

---

### 4.2 受控表单控件与 IME 输入保护

Kanso 的 `.onInput` 内置了 `compositionstart` / `compositionend` 状态追踪。在使用中文、日文、韩文输入法拼写过程中，不会提前触发受控值回写，确保输入法候选词缓冲不被外部信号更新打断。

```ts
import { Button, Checkbox, Form, Input, Option, Select, Textarea } from '@kanso/core';

// 受控输入控件
Input()
  .value(m.keyword)
  .placeholder('搜索任务...')
  .autofocus()
  .onInput((value) => m.setKeyword(value));

Textarea()
  .rows(3)
  .value(m.notes)
  .onInput((value) => m.setNotes(value));

// Select 编译器与运行时均保证先挂载子 Option 节点，再同步当前选中 value
Select()
  .value(m.status)
  .onChange((value) => m.setStatus(value))
  .children(
    Option('todo', '待处理'),
    Option('doing', '进行中'),
    Option('done', '已完成')
  );

Checkbox()
  .checked(m.agreed)
  .onChange((_val, checked) => m.setAgreed(checked));

// 原生 FormData 提交（自动调用 e.preventDefault()）
Form(
  { gap: 12 },
  Input().name('title'),
  Button('保存').type('submit').primary()
).onSubmit((formData) => {
  const title = String(formData.get('title') ?? '');
  m.createItem(title);
});
```

---

### 4.3 原生拖放交互

Kanso 对 HTML5 原生拖放 API 进行了人机工学封装。当元素声明 `.onDrop(handler)` 时，若未显式定义 `.onDragOver()`，框架会自动注册 `dragover` 的 `preventDefault()` 放行逻辑，避免遗漏导致无法放置的问题：

```ts
// 拖拽源
Row(Text(item.title))
  .card()
  .pad(10)
  .draggable()
  .onDragStart((e) => {
    e.dataTransfer?.setData('text/plain', String(item.id));
  });

// 放置目标区
Column({ gap: 8, pad: 12 })
  .panel()
  .onDrop((e) => {
    const id = Number(e.dataTransfer?.getData('text/plain'));
    if (!Number.isNaN(id)) m.moveItem(id);
  });
```

---

## 5. 逃生舱与工程化扩展（Escape Hatches & Scaling Up）

### 5.1 词法作用域依赖注入：`createToken` / `provide` / `inject`

当需要在多层级视图树之间共享配置或局部模型实例时，使用基于 `Owner` 树向上查找的令牌机制，无需在 DOM 中包裹额外的 `<Provider>` 组件节点：

```ts
import { Text, createToken, inject, provide, view } from '@kanso/core';

export const LocaleToken = createToken<'zh-CN' | 'en-US'>('zh-CN');

const GreetingLabel = view(() => {
  const locale = inject(LocaleToken);
  return Text(locale === 'zh-CN' ? '欢迎回来' : 'Welcome back');
});

export const PageContainer = view(() => {
  provide(LocaleToken, 'en-US');
  return GreetingLabel();
});
```

---

### 5.2 原生 DOM 指令桥 `.use()` 与节点引用 `.ref()`

- **一次性获取真实 DOM 元素**：调用 `.ref((el) => { ... })`。
- **响应式接入第三方原生 DOM 库（ECharts、Canvas 2D、Monaco、WebGL、IntersectionObserver 等）**：编写符合 `DomDirective<El, Opts>` 签名的指令函数并通过 `.use(directive, reactiveOptions)` 挂载。Kanso 会在首次挂载时传入初始参数，在信号变更时调用 `update(nextOptions)`，并在视图卸载时自动调用 `destroy()`。

```ts
import { Box, view, type DomDirective } from '@kanso/core';

export interface ChartConfig {
  series: number[];
  color: string;
}

export const canvasBarDirective: DomDirective<HTMLCanvasElement, ChartConfig> = (
  canvas,
  initialConfig
) => {
  const render = (cfg: ChartConfig) => {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    // 绘制逻辑...
  };

  render(initialConfig);

  return {
    update(nextConfig) {
      render(nextConfig);
    },
    destroy() {
      // 释放外部实例或观察器监听
    },
  };
};

// 在视图中绑定响应式参数
export const AnalyticsChart = view(MetricsModel, (m) =>
  Box()
    .as('canvas')
    .fullWidth()
    .height(160)
    .use(canvasBarDirective, () => ({
      series: [...m.points],
      color: '#6366f1',
    }))
);
```

---

### 5.3 副作用清理、退场协同与错误边界

- **`onCleanup(fn)`**：在当前视图、`When` 分支或列表行对应的 `Owner` 销毁时同步执行清理逻辑（如清除定时器、断开 WebSocket）。
- **`onExit(fn)`**：注册返回 `Promise` 的退场动画钩子。当条件分支切换或节点移除时，Kanso 会立即停止该分支的响应式副作用，但**延迟真实 DOM 节点的移除直至 `Promise` 完成**。
- **`Catch(tryRender, fallback)`**：声明式错误边界。捕获子视图渲染与响应式更新期间抛出的异常，并提供 `reset()` 回调实现局部子树自愈恢复。
- **`defineElement(tagName, viewFn)`**：将任意 Kanso 视图封装为标准 Custom Element（Web Component），可直接嵌入现有的 React、Vue 或静态 HTML 页面中。

---

### 5.4 官方无头组件库、路由、SSR 与测试

#### 官方组件套件（`@kanso/core` & `@kanso/ui`）

- `@kanso/core` 内置基于浏览器原生 Top-Layer 的 `Dialog`、`Popover` 与 `Portal`。
- `@kanso/ui`（零外部依赖，支持按需 Tree-Shaking）提供符合 WAI-ARIA 键盘无障碍规范的 `Tabs`、`Drawer`（侧滑抽屉）、`Combobox`（可搜索命令下拉框）、`Tooltip`、`SortableList`、`DynamicVirtualList`，以及内置指令 `sparklineDirective` 与 `clickOutsideDirective`。

#### 类型安全路由（`@kanso/router`）

```ts
import { Link, RouterOutlet, createRouter, route } from '@kanso/router';
import { Text } from '@kanso/core';

export const router = createRouter({
  mode: 'history',
  useViewTransitions: true,
  routes: [
    route({ path: '/', view: () => HomeView() }),
    route({
      path: '/issues/:issueId',
      preload: ({ params }) => IssueModel.fetchById(params.issueId),
      view: (ctx) => Text(() => `Issue #${ctx.params().issueId}`),
    }),
    route({
      path: '/analytics',
      lazy: () => import('./views/analytics').then((m) => m.AnalyticsView),
    }),
  ],
});
```

#### 服务端渲染与乱序流式水合（`@kanso/ssr`）

- `renderToString`、`renderSSR` 和 `renderSSRAsync` 通过请求所属的 Owner 隔离 DOM 和响应式任务。SSR 不向 `globalThis` 写入 DOM。跨端自定义节点通过 `RawHTML(doc => doc.createElement('div'))` 获取当前文档。请为每个请求创建独立的可变模型。
- `AsyncBoundary` + `renderToStreamAsync`：Web 标准 `ReadableStream` 乱序异步流式 SSR，首包立即输出同步骨架，各异步边界按实际完成先后独立推送 `<template>` 替换块，消除慢接口队头阻塞。
- `Island` + `hydrateIslands`：支持 `eager`、`visible`、`interaction` 三种水合策略的原地无损 DOM 领养（不重建已有节点、不丢失焦点）。

#### 开发者工具（`@kanso/devtools`）与单元测试（`@kanso/testing`）

- **调试与源码定位**：开发环境挂载 `mountDevtools({ models })` 后，支持多时间点状态快照回滚（Time-Travel），并可通过 **`Alt + Click`**（或面板中的 `🎯 拾取`）高亮并定位页面任意元素对应的 `.ts` 源文件与行号（`data-k-loc`）。
- **无头模型测试**：由于 `model` 不耦合 DOM，业务逻辑可直接在 Node / Vitest 环境中进行零延迟验证：

```ts
import { expect, test } from 'vitest';
import { OrderModel } from './order.model';

test('calculates discounted amount reactively', () => {
  const order = OrderModel.create({ unitPrice: 100, quantity: 2 });
  expect(order.finalAmount).toBe(180);

  order.applyFlashDiscount();
  expect(order.finalAmount).toBe(240);

  order.dispose();
});
```

---

## 6. 核心 API 速查表（API Reference Summary）

| 领域 | 核心 API | 说明 |
| :--- | :--- | :--- |
| **状态图** | `model({ field, get derived(), action() })` | 创建脱离 DOM 的响应式模型单例与蓝图 |
| **模型扩展** | `.create()` / `.validate()` / `.persist()` / `.resource()` | 局部实例克隆、表单校验、本地存储同步、防竞态异步资源 |
| **视图与挂载** | `view(Model?, fn)` / `mount(App, root)` / `defineElement()` | 声明单次执行视图投影、挂载 DOM、导出标准 Web Component |
| **空间原语** | `Column`, `Row`, `Grid`, `Stack`, `Box`, `Spacer`, `Divider` | 弹性、网格与层叠布局原语 |
| **内容与表单** | `Text`, `Badge`, `Button`, `Image`, `Form`, `Input`, `Select`, `Option`, `Checkbox`, `Textarea` | 语义化内容节点与内置 IME 保护的表单控件 |
| **控制流** | `When(cond, then, else?)` / `Match(res, branches)` / `For(list, fn)` | 细粒度条件分支、异步状态匹配与 LIS 键值列表 |
| **高阶样式** | `.hover()`, `.dark()`, `.sm/.md/.lg()`, `.container()`, `.cq()`, `keyframes()`, `.css()` | 编译期零运行时原子 CSS 提取与动态样式绑定 |
| **逃生舱与生命周期** | `.use(directive, opts)` / `.ref()` / `onCleanup()` / `onExit()` / `Catch()` | 第三方原生 DOM 库桥接、清理钩子、退场动画协同与错误边界 |
| **依赖注入** | `createToken(default?)` / `provide(token, val)` / `inject(token)` | 基于 `Owner` 树的零包装节点词法依赖注入 |
