import {
  Badge,
  Box,
  Button,
  Column,
  Divider,
  Input,
  Row,
  Select,
  Option,
  Spacer,
  Text,
  When,
  getTheme,
  inject,
  toggleTheme,
  view,
} from '@kanso/core';
import { Link } from '@kanso/router';
import { kansoStats } from 'virtual:kanso-stats';
import {
  ASSIGNEES,
  FlowWorkspace,
  PRIORITIES,
  RouterToken,
} from '../models/workspace';

export const WorkspaceSidebar = view(FlowWorkspace, (m) => {
  const router = inject(RouterToken);

  return Column(
    { gap: 14, pad: 16 },
    // 1. Brand Header
    Row(
      Row(
        { gap: 10 },
        Box(Text('流').font(15).bold().center())
          .size(30)
          .radius(8)
          .bg('linear-gradient(135deg, #6366f1 0%, #8b5cf6 100%)')
          .color('#ffffff')
          .pad(4),
        Column(
          { gap: 0 },
          Text('简流 FlowBoard').font(15).bold(),
          Text('Kanso v0.5 协同工作台').font(11).muted()
        )
      ).middle(),
      Badge('Pure TS').font(10).mono()
    ).between(),

    // 2. Quick Command Palette & Primary Create Action
    Row(
      { gap: 8 },
      Button('🔍 搜索或指令…  ⌘K')
        .id('open-cmd-btn')
        .secondary()
        .grow()
        .click(m.openCmd),
      Button('+ 新建')
        .id('open-create-btn')
        .primary()
        .shrink(0)
        .click(() => m.openCreateModal('todo'))
    ),

    // 3. Multi-Route Navigation (`@kanso/router` Links)
    Column(
      { gap: 4 },
      Text('工作空间视图').font(11).bold().muted().padX(6),
      router ? Link(router, '/board', '🗂  敏捷拖拽看板') : null,
      router ? Link(router, '/list', '📋  列表与行内编排') : null,
      router ? Link(router, '/analytics', '📊  团队效能洞察') : null
    ),

    Divider(),

    // 4. Live Sprint Progress Card (Reactive `.css({ width })` bar!)
    Column(
      { gap: 8, pad: 12 },
      Row(
        Text('Sprint 26.4 交付进度').font(12).bold(),
        Text(`${m.metrics.completionPct}%`).font(12).bold().mono().primary()
      ).between(),

      Box(
        Box()
          .height(6)
          .pill()
          .bg('linear-gradient(90deg, #6366f1, #10b981)')
          .css({
            width: `${m.metrics.completionPct}%`,
            transition: 'width 0.25s ease',
          })
      )
        .fullWidth()
        .height(6)
        .pill()
        .bg('var(--k-subtle)')
        .overflowHidden(),

      Row(
        Text(`已完成 ${m.metrics.doneCount}/${m.metrics.total} 项`).font(11).muted(),
        Text(`${m.metrics.donePoints}/${m.metrics.totalPoints} SP`).font(11).mono().muted()
      ).between()
    ).panel(),

    // 5. Quick Member Filter
    Column(
      { gap: 6 },
      Row(
        Text('按负责人筛选').font(11).bold().muted(),
        When(
          m.filterAssignee !== 'all',
          Button('重置').ghost().font(11).padX(6).padY(1).click(() => m.setFilterAssignee('all'))
        )
      )
        .between()
        .padX(4),

      ...ASSIGNEES.map((person) =>
        Row(
          Text(`👤 ${person}`).font(12),
          Badge(m.issues.filter((i) => i.assignee === person).length).font(10).mono()
        )
          .between()
          .padX(10)
          .padY(6)
          .radius(8)
          .pointer()
          .bg(m.filterAssignee === person ? 'var(--k-subtle)' : 'transparent')
          .color(m.filterAssignee === person ? 'var(--k-primary)' : 'var(--k-text)')
          .click(() => m.setFilterAssignee(person))
      )
    ),

    Spacer(),

    Divider(),

    // 6. Telemetry & Theme / Persistence Controls
    Column(
      { gap: 8 },
      Row(
        Button(getTheme() === 'dark' ? '☀️ 浅色' : '🌙 深色')
          .secondary()
          .grow()
          .click(() => toggleTheme()),
        Button('↺ 重置数据')
          .ghost()
          .font(12)
          .click(m.resetDemoData)
      ).gap(6),
      Text(
        `AOT 模板 ${kansoStats.templatesExtracted} · 蒸发节点 ${kansoStats.staticNodesEvaporated} · 自动持久化`
      )
        .font(10)
        .mono()
        .muted()
    )
  )
    .width(256)
    .shrink(0)
    .bg('var(--k-surface)')
    .border('1px solid var(--k-border)')
    .css({ minHeight: '100vh' });
});

export const TopFilterToolbar = view(FlowWorkspace, (m) =>
  Row(
    { gap: 12, wrap: true },
    Row(
      { gap: 8 },
      Input()
        .id('flow-filter-input')
        .width(240)
        .placeholder('过滤任务编号、标题、标签或负责人…')
        .value(m.keyword)
        .onInput(m.setKeyword),

      Select()
        .id('flow-priority-select')
        .value(m.filterPriority)
        .onChange((val) => m.setFilterPriority(val))
        .children(
          Option('all', '全部优先级'),
          ...PRIORITIES.map((p) => Option(p.id, p.label))
        ),

      When(
        m.keyword || m.filterPriority !== 'all' || m.filterAssignee !== 'all',
        Button('清空筛选').ghost().click(m.clearFilters)
      )
    ).middle(),

    Row(
      { gap: 8 },
      When(
        m.metrics.urgentOpenCount > 0,
        Badge(`🔥 ${m.metrics.urgentOpenCount} 项 P0 紧急待攻坚`).bg('rgba(239,68,68,0.14)').color('#ef4444')
      ),
      Badge(`当前命中 ${m.filteredIssues.length} 项`).mono()
    ).middle()
  )
    .between()
    .padX(24)
    .padY(14)
    .bg('var(--k-surface)')
    .border('1px solid var(--k-border)')
);
