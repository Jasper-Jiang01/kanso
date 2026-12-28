import {
  Badge,
  Button,
  Catch,
  Checkbox,
  Column,
  Dialog,
  Divider,
  Form,
  Grid,
  Input,
  Label,
  List,
  Match,
  Option,
  Popover,
  RawHTML,
  Row,
  Select,
  Text,
  Textarea,
  VirtualList,
  getTheme,
  toggleTheme,
  view,
} from '@kanso/core';
import { Link, RouterOutlet, createRouter, route } from '@kanso/router';
import { kansoStats } from 'virtual:kanso-stats';
import { NoteDraftBlueprint, WorkbenchModel } from '../models/workbench';
import { ArenaPage } from './arena';

// Sibling view reading the exact same detached State Graph — zero props, zero context!
const MirrorCounterView = view(WorkbenchModel, (m) =>
  Row({ gap: 10, align: 'center', justify: 'between' })
    .surface('panel')
    .pad(12)
    .children(
      Text('兄弟视图实时同步（无 Props / 无 Context）').tone('muted').font(12),
      Row({ gap: 8, align: 'center' }).children(
        Badge(() => `count = ${m.count}`).mono(),
        Badge(() => `sum = ${m.diamondSum}`).mono()
      )
    )
);

const localDraft = NoteDraftBlueprint.create({ text: '临时草稿（独立实例）' });
const hugeVirtualItems = Array.from({ length: 100_000 }, (_, i) => ({
  id: i + 1,
  code: `KV-${String(i + 1).padStart(6, '0')}`,
  region: ['上海', '北京', '深圳', '东京', '法兰克福'][i % 5],
}));

// Page 1: Core Reactivity, Async Resource & 1,000-Row LIS List
const CoreBenchPage = view(WorkbenchModel, (m) =>
  Grid({ cols: 1, gap: 16 })
    .md({ cols: 2, gap: 16 })
    .children(
      // Card 1: Detached State Graph
      Column({ gap: 14, pad: 20 })
        .surface('card')
        .hover({ borderColor: 'var(--k-primary)' })
        .children(
          Row({ justify: 'between', align: 'center' }).children(
            Text('1. 独立状态图 & 无闪烁菱形响应').heading(2),
            Badge('Push-Pull Signal').mono()
          ),
          Text('状态定义在 DOM 之外，多个视图直接订阅同一节点。修改 count 时 doubled 与 tripled 惰性更新，diamondSum 单次收敛。')
            .tone('muted')
            .font(13),
          Row({ gap: 12, align: 'center' })
            .surface('panel')
            .pad(14)
            .children(
              Column({ gap: 2 }).grow().children(
                Text('count').tone('muted').font(12),
                Text(() => m.count).font(24).bold().mono().tabular().tone('primary')
              ),
              Column({ gap: 2 }).grow().children(
                Text('×2 / ×3').tone('muted').font(12),
                Text(() => `${m.doubled} / ${m.tripled}`).font(18).bold().mono().tabular()
              ),
              Column({ gap: 2 }).grow().children(
                Text('diamondSum').tone('muted').font(12),
                Text(() => m.diamondSum).font(24).bold().mono().tabular().tone('success')
              )
            ),
          Row({ gap: 8 }).children(
            Button('−1').onPress(m.dec),
            Button('+1').variant('primary').onPress(m.inc),
            Button('归零').variant('ghost').onPress(m.resetCount)
          ),
          MirrorCounterView()
        ),

      // Card 2: Async Resource & AbortSignal
      Column({ gap: 14, pad: 20 })
        .surface('card')
        .hover({ borderColor: 'var(--k-primary)' })
        .children(
          Row({ justify: 'between', align: 'center' }).children(
            Text('2. 内建异步原语 & 自动竞态取消').heading(2),
            Badge('AbortSignal').mono()
          ),
          Text('无 useEffect / loading flag 样板代码。快速连续切换请求时，底层自动 abort 旧请求并丢弃过期响应。')
            .tone('muted')
            .font(13),
          Row({ gap: 12, align: 'center' })
            .surface('panel')
            .pad(14)
            .children(
              Match(m.user, {
                loading: () =>
                  Row({ gap: 8, align: 'center' }).children(
                    Badge('加载中...').tone('primary'),
                    Text(() => `正在请求用户 #${m.userId}`).tone('muted').font(13)
                  ),
                error: (err) => Text(`请求出错：${err.message}`).tone('danger').font(13),
                ready: (u) =>
                  Column({ gap: 4 }).children(
                    Row({ gap: 8, align: 'center' }).children(
                      Text(u.name).bold().font(15),
                      Badge(u.role).tone('success')
                    ),
                    Text(`用户 #${u.id} · ${u.city} · 耗时 ${u.latencyMs}ms`).tone('muted').font(12)
                  ),
              })
            ),
          Row({ gap: 8, align: 'center', wrap: true }).children(
            Button('切换下一个').variant('primary').onPress(m.nextUser),
            Button('连发 3 次竞态测试').variant('danger').onPress(m.burstUsers),
            Badge(() => `已自动取消: ${m.abortedCount}`).mono()
          ),
          Divider(),
          Row({ gap: 8, align: 'center' }).children(
            Input()
              .grow()
              .placeholder('中文 IME 安全草稿（scoped model）...')
              .value(() => localDraft.text)
              .onInput((v) => localDraft.setText(v)),
            Button('清空').variant('ghost').onPress(localDraft.clear)
          )
        ),

      // Card 3: 1,000-Row LIS List (full width on desktop via 2-card layout)
      Column({ gap: 14, pad: 20 })
        .surface('card')
        .children(
          Row({ justify: 'between', align: 'center' }).children(
            Text('3. 1,000 行 LIS 列表 & 定点补丁').heading(2),
            Badge(() => `${m.visibleCount} 行`).mono()
          ),
          Row({ gap: 8, wrap: true }).children(
            Input()
              .grow()
              .placeholder('搜索节点 / 分组 / ID（支持中文 IME 保护）...')
              .value(() => m.query)
              .onInput((v) => m.setQuery(v)),
            Button('按分数排序').onPress(m.toggleSort),
            Button('整体倒序').onPress(m.reverseList)
          ),
          Row({ justify: 'between', align: 'center' }).children(
            Text('点击任意行“+1”，仅更新该行对应的 DOM 文本槽位').tone('muted').font(12),
            Badge(() => `最近耗时: ${m.lastPatchMs} ms`).mono()
          ),
          Column({ gap: 4 })
            .maxHeight(260)
            .scrollY()
            .surface('panel')
            .pad(8)
            .children(
              List(
                () => m.filteredItems.slice(0, 120),
                (item) => item.id,
                (item) =>
                  Row({ justify: 'between', align: 'center', gap: 8 })
                    .padX(10)
                    .padY(6)
                    .radius(6)
                    .surface('subtle')
                    .children(
                      Row({ gap: 8, align: 'center' }).children(
                        Text(() => item().name).mono().font(12).bold(),
                        Badge(() => item().group)
                      ),
                      Row({ gap: 8, align: 'center' }).children(
                        Text(() => `分数 ${item().score}`).mono().font(12).tone('muted'),
                        Badge(() => `点击 ${item().hits}`).mono(),
                        Button('+1').onPress(() => m.bumpRow(item().id))
                      )
                    )
              )
            )
        ),

      // Card 4: Compiler Stats & Web Component
      Column({ gap: 14, pad: 20 })
        .surface('card')
        .children(
          Row({ justify: 'between', align: 'center' }).children(
            Text('4. AOT 编译器实时战果').heading(2),
            Badge('Oxc Rust Parser').mono()
          ),
          Grid({ cols: 2, gap: 10 }).children(
            Column({ gap: 2, pad: 12 }).surface('panel').children(
              Text('提取 <template> 数').tone('muted').font(12),
              Text(kansoStats.templatesExtracted).font(22).bold().mono().tone('primary')
            ),
            Column({ gap: 2, pad: 12 }).surface('panel').children(
              Text('蒸发静态节点数').tone('muted').font(12),
              Text(kansoStats.staticNodesEvaporated).font(22).bold().mono().tone('success')
            ),
            Column({ gap: 2, pad: 12 }).surface('panel').children(
              Text('动态槽位绑定数').tone('muted').font(12),
              Text(kansoStats.dynamicSlotsBound).font(22).bold().mono()
            ),
            Column({ gap: 2, pad: 12 }).surface('panel').children(
              Text('生成原子 CSS 规则').tone('muted').font(12),
              Text(kansoStats.atomicRulesGenerated).font(22).bold().mono()
            )
          ),
          Column({ gap: 6 }).children(
            Text('编译产物片段预览（原生 <template>）：').tone('muted').font(12),
            Text(kansoStats.sampleSnippet || '（AOT 模板已在构建期生成）')
              .mono()
              .font(11)
              .pad(10)
              .surface('panel')
              .maxHeight(92)
              .scrollY()
          ),
          Divider(),
          Column({ gap: 6 }).children(
            Text('Web Component 互操作（同一份 detached Model）：').tone('muted').font(12),
            RawHTML(() => document.createElement('kanso-badge-counter'))
          )
        )
    )
);

// Page 2: Production Hardening — Forms, Native Dialog/Popover & Error Boundary
const ProductionFeaturesPage = view(WorkbenchModel, (m) =>
  Grid({ cols: 1, gap: 16 })
    .md({ cols: 2, gap: 16 })
    .children(
      // FormData + IME-safe controls
      Column({ gap: 14, pad: 20 })
        .surface('card')
        .children(
          Row({ justify: 'between', align: 'center' }).children(
            Text('原生 FormData 表单 & IME 保护').heading(2),
            Badge('Zero Boilerplate').mono()
          ),
          Form({ gap: 10 })
            .onSubmit(m.submitFeedback)
            .children(
              Input().name('author').placeholder('你的名字（支持中文拼音组合保护）'),
              Select()
                .name('tier')
                .children(
                  Option('core', '核心运行时 (@kanso/core)'),
                  Option('compiler', 'AOT 编译器 (@kanso/compiler)'),
                  Option('router', '信号路由 (@kanso/router)')
                ),
              Textarea().name('notes').rows(3).placeholder('输入架构反馈或压测备注...'),
              Label().children(
                Checkbox().name('subscribe').checked(true),
                Text('启用 SourceMap 与编译期防呆检查').font(13)
              ),
              Button('提交表单').type('submit').variant('primary')
            ),
          Column({ gap: 4, pad: 12 }).surface('panel').children(
            Text('最近提交结果：').tone('muted').font(12),
            Text(() => m.lastSubmission).mono().font(12).tone('primary')
          )
        ),

      // Catch Error Boundary + Native Dialog & Popover
      Column({ gap: 14, pad: 20 })
        .surface('card')
        .children(
          Row({ justify: 'between', align: 'center' }).children(
            Text('声明式 Catch 错误边界 & 原生浮层').heading(2),
            Badge('<dialog> + Popover').mono()
          ),
          Text('局部子树抛错时自动隔离并回收出错节点，不影响全局状态与其他卡片运行。')
            .tone('muted')
            .font(13),
          Column({ pad: 14, gap: 10 })
            .surface('panel')
            .children(
              Catch(
                () =>
                  Row({ justify: 'between', align: 'center' }).children(
                    Text(() => {
                      if (m.triggerCrash) throw new Error('模拟渲染期状态异常');
                      return `受保护子树运行正常（共享 count = ${m.count}）`;
                    }).font(13),
                    Button('触发局部异常').variant('danger').onPress(m.crashSubtree)
                  ),
                (err, reset) =>
                  Column({ gap: 8 }).children(
                    Text(`已隔离错误：${err.message}`).tone('danger').bold().font(13),
                    Button('一键恢复子树').variant('primary').onPress(() => {
                      m.recoverSubtree();
                      reset();
                    })
                  )
              )
            ),
          Divider(),
          Row({ gap: 10, align: 'center', wrap: true }).children(
            Button('打开原生 <dialog> 模态框').variant('primary').onPress(m.openDialog),
            Popover({
              label: '查看原生 Popover',
              content: () =>
                Column({ gap: 4 }).children(
                  Text('浏览器原生 Top-Layer 浮层').bold().font(13),
                  Text('零 Portal、零 z-index 冲突，自动维护 aria-expanded。').tone('muted').font(12)
                ),
            })
          ),
          Dialog({
            open: () => m.dialogOpen,
            onClose: m.closeDialog,
            title: 'Kanso 原生模态框',
            content: () =>
              Column({ gap: 12 }).children(
                Text('Kanso 原生 <dialog>').heading(2),
                Text('支持 Esc 键自动取消、点击遮罩关闭以及关闭后自动归还触发按钮焦点。')
                  .tone('muted')
                  .font(13),
                Row({ justify: 'end', gap: 8 }).children(
                  Button('关闭').variant('primary').onPress(m.closeDialog)
                )
              ),
          })
        ),

      // 100,000-Row Pooled VirtualList Showcase
      Column({ gap: 12, pad: 20 })
        .surface('card')
        .children(
          Row({ justify: 'between', align: 'center' }).children(
            Text('100,000 行池化虚拟滚动（VirtualList）').heading(2),
            Badge('O(visible) DOM Pool').mono()
          ),
          Text('十万条数据仅维护约 15 个复用 DOM 槽位，滚动时仅触发模运算槽位 Signal 更新与 translateY 位移，零节点创建/销毁。')
            .tone('muted')
            .font(13),
          Column({ pad: 6 })
            .surface('panel')
            .children(
              VirtualList({
                items: () => hugeVirtualItems,
                itemHeight: 34,
                height: 220,
                overscan: 3,
                renderItem: (item, idx) =>
                  Row({ justify: 'between', align: 'center' })
                    .padX(10)
                    .height(30)
                    .surface('subtle')
                    .children(
                      Text(() => `#${idx() + 1} · ${item().code}`).mono().font(12).bold(),
                      Badge(() => item().region)
                    ),
              })
            )
        )
    )
);

const appRouter = createRouter({
  mode: 'hash',
  initialUrl: '/',
  routes: [
    route({ path: '/', view: () => CoreBenchPage() }),
    route({ path: '/arena', view: () => ArenaPage() }),
    route({ path: '/production', view: () => ProductionFeaturesPage() }),
  ],
  fallback: () => CoreBenchPage(),
});

export const AppView = view(WorkbenchModel, () =>
  Column({ gap: 20, pad: 24 })
    .maxWidth(1080)
    .center()
    .children(
      // Header + Theme Switcher + Router Navigation
      Row({ justify: 'between', align: 'center', gap: 12, wrap: true }).children(
        Column({ gap: 6 }).children(
          Row({ gap: 8, align: 'center', wrap: true }).children(
            Badge('Kanso v0.4').tone('primary'),
            Badge('AI-Native llms.txt').mono(),
            Badge('In-Place SSR').mono(),
            Badge('100k VirtualList').mono()
          ),
          Text('Kanso 交互工作台').heading(1)
        ),
        Row({ gap: 8, align: 'center', wrap: true }).children(
          Link(appRouter, '/', '核心引擎 & 列表'),
          Link(appRouter, '/arena', 'VDOM vs Kanso 竞技场'),
          Link(appRouter, '/production', '生产特性（表单/容错/弹窗）'),
          Button(() => (getTheme() === 'dark' ? '切换亮色' : '切换暗色')).onPress(() => {
            toggleTheme();
          })
        )
      ),
      Text('纯 TypeScript 声明式布局原语 · 脱离 UI 的状态图内核 · 构建期静态蒸发为原生 <template> 与响应式原子 CSS')
        .tone('muted')
        .font(14),
      Divider(),
      RouterOutlet(appRouter)
    )
);
