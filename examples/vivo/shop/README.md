# 用 Kanso 写一个可交互的 vivo 商城

入口是 `examples/vivo/shop/index.html`。原门户仍在 `examples/vivo/index.html`。两个页面互相独立，共用本地 Kanso 编译器和运行时。商城商品图和活动图随仓库提供，见[素材清单](assets.md)。本例仅在浏览器中模拟交易，没有支付、发货或后端请求。

## 运行与测试

在仓库根目录使用 Node 22 和 pnpm 10。安装依赖并构建后，访问 [商城开发页面](http://localhost:5198/shop/)。

```sh
pnpm install --frozen-lockfile
pnpm build
pnpm dev:vivo
```

编辑后重新构建商城，再执行三浏览器测试与交互基准。

```sh
pnpm --filter @kanso/vivo build:shop
pnpm exec playwright install --only-shell chromium firefox webkit
pnpm exec playwright test tests/browser/vivo-shop.spec.mjs
pnpm bench:vivo vivo-results.json
```

部署演示时使用 `examples/vivo/shop/dist` 目录。生产包中的图片通过 Vite 的本地资源导入打包，应用本身不需要外部服务。公开部署前请确认素材授权。

## 代码导读

- `catalog.ts` 维护 13 个商品、三张轮播图和选配价格，商品编号和选配版本共同决定购物袋条目。
- `store.ts` 用 `model` 的派生 getter 计算当前产品、搜索结果、数量和合计。只持久化购物袋，恢复时丢弃未知型号、重复键与无效数量。示例库存上限为每种配置 999 件。
- `main.ts` 用 `view` 组合导航、轮播、产品网格和原生对话框。`For` 根据商品编号或条目键复用节点，`When` 处理空状态和结算阶段。`shop.css` 管理响应式尺寸、字体与视觉样式。
- `tests/browser/vivo-shop.spec.mjs` 使用本地生产包和独立站点存储。测试覆盖回车搜索、分类、图片解码、多规格合并、持久化、移除后的节点身份、移动端触控、模拟结算和弹窗子树清理。
- `scripts/benchmark-vivo.mjs` 使用相同生产包。每批 40 次 DOM 点击，每次等候微任务、强制读取布局并检查中间态。数量在 1 和 2 之间切换，分类在全部 13 款与 X 系列 4 款之间切换。5 批预热后记录 25 批。结果含脚本和布局成本，不含绘制、用户输入排队及真实网络。

## 本例中发现的键盘问题

在搜索框回车时，Kanso 的模型操作会同步打开下一个对话框，焦点随即进入关闭按钮。浏览器继续执行 Enter 的默认点击会立即关闭详情。处理器在确认不处于输入法组合输入后先调用 `preventDefault()`，再选择搜索结果。该流程已加入三浏览器回归。
