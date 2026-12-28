import {
  Badge,
  Button,
  Column,
  Divider,
  Grid,
  Input,
  List,
  Match,
  RawHTML,
  Row,
  Text,
  view,
} from '@kanso/core';
import { kansoStats } from 'virtual:kanso-stats';
import { NoteDraftBlueprint, WorkbenchModel } from '../models/workbench';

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

// Scoped instance demo using NoteDraftBlueprint.create()
const localDraft = NoteDraftBlueprint.create({ text: '临时草稿（独立实例）' });

export const AppView = view(WorkbenchModel, (m) =>
  Column({ gap: 20, pad: 24 })
    .maxWidth(1080)
    .center()
    .children(
      // Header
      Column({ gap: 8 }).children(
        Row({ gap: 10, align: 'center', wrap: true }).children(
          Badge('Kanso v0.1').tone('primary'),
          Badge('Zero JSX').mono(),
          Badge('Zero HTML Templates').mono(),
          Badge('Oxc AOT Compiled').mono()
        ),
        Text('Kanso 交互工作台').heading(1),
        Text('纯 TypeScript 声明式布局原语 · 脱离 UI 的状态图内核 · 构建期静态蒸发为原生 <template> 与原子 CSS').tone('muted')
      ),

      Divider(),

      // 2x2 Architecture Showcase Grid
      Grid({ cols: 2, gap: 16 }).children(
        // Card 1: Detached State Graph & Diamond Glitch-Free Reactivity
        Column({ gap: 14, pad: 20 })
          .surface('card')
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

        // Card 2: Built-in Async Resource & AbortSignal Cancellation
        Column({ gap: 14, pad: 20 })
          .surface('card')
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
                  error: (err) =>
                    Text(`请求出错：${err.message}`).tone('danger').font(13),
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
                .placeholder('局部 scoped model 草稿...')
                .value(() => localDraft.text)
                .onInput((v) => localDraft.setText(v)),
              Button('清空').variant('ghost').onPress(localDraft.clear)
            )
          ),

        // Card 3: 1,000-Row LIS List & O(1) Single-Row Patching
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
                .placeholder('搜索节点 / 分组 / ID...')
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

        // Card 4: AOT Compiler Live Proof & Web Component Interop
        Column({ gap: 14, pad: 20 })
          .surface('card')
          .children(
            Row({ justify: 'between', align: 'center' }).children(
              Text('4. AOT 编译器实时战果').heading(2),
              Badge('Oxc Rust Parser').mono()
            ),
            Text('构建期将纯 TS 布局链“蒸发”为原生 <template> 与原子 CSS，以下数据由 virtual:kanso-stats 真实导出：')
              .tone('muted')
              .font(13),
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
    )
);
