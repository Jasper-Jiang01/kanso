import {
  Badge,
  Box,
  Button,
  Column,
  For,
  Grid,
  Input,
  Option,
  Row,
  Select,
  Spacer,
  Text,
  When,
  inject,
  view,
  type ReactiveItem,
} from '@kanso/core';
import type { Router } from '@kanso/router';
import {
  ColumnQuickDraft,
  FlowWorkspace,
  PRIORITIES,
  RouterToken,
  STATUS_COLUMNS,
  priorityMeta,
  type Issue,
  type IssueStatus,
} from '../models/workspace';

export const KanbanBoardView = view(FlowWorkspace, (m) =>
  Column(
    { gap: 16, pad: 24 },
    Row(
      Column(
        { gap: 2 },
        Text('敏捷拖拽看板').heading(2),
        Text('支持跨列原生拖拽（Drag & Drop）、列内独立局部状态新建（Model.create）与一键流转')
          .font(12)
          .muted()
      ),
      Badge('提示：拖动任意卡片到目标列，或点击编号进入详情页').font(11)
    ).between(),

    Grid(
      { cols: 4, gap: 14 },
      ...STATUS_COLUMNS.map((col) => KanbanColumn(col.id, col.label, col.dot, m))
    )
  )
);

function KanbanColumn(
  status: IssueStatus,
  label: string,
  dotColor: string,
  m: typeof FlowWorkspace
) {
  // Component-local isolated state instance! Typing in one column never leaks into sibling columns.
  const localDraft = ColumnQuickDraft.create();
  const router = inject(RouterToken);

  const submitQuick = () => {
    if (m.quickCreateInColumn(status, localDraft.title, localDraft.priority)) {
      localDraft.reset();
    }
  };

  return Column(
    { gap: 10, pad: 12 },
    // Column Header
    Row(
      Row(
        { gap: 8 },
        Box().size(9).pill().bg(dotColor),
        Text(label).font(13).bold(),
        Badge(m.groupedByStatus[status].length).font(11).mono()
      ).middle(),
      Button('+')
        .id(`quick-add-btn-${status}`)
        .ghost()
        .padX(8)
        .padY(2)
        .click(localDraft.toggle)
    ).between(),

    // Per-Column Scoped Inline Quick-Create Box (`ColumnQuickDraft.create()`)
    When(
      localDraft.open,
      Column(
        { gap: 8, pad: 10 },
        Input()
          .id(`quick-input-${status}`)
          .fullWidth()
          .placeholder(`在「${label}」输入标题，回车创建…`)
          .value(localDraft.title)
          .autofocus()
          .onInput(localDraft.setTitle)
          .onKeyDown((e) => {
            if (e.key === 'Enter') submitQuick();
            if (e.key === 'Escape') localDraft.reset();
          }),
        Row(
          Select()
            .value(localDraft.priority)
            .onChange((val) => localDraft.setPriority(val))
            .children(...PRIORITIES.map((p) => Option(p.id, p.label))),
          Spacer(),
          Button('取消').ghost().font(12).padX(8).padY(4).click(localDraft.reset),
          Button('添加').id(`quick-submit-${status}`).primary().font(12).padX(10).padY(4).click(submitQuick)
        ).middle()
      )
        .card()
        .border('1px solid var(--k-primary)')
    ),

    // Draggable Cards List
    Column(
      { gap: 10 },
      For(m.groupedByStatus[status], (item) => KanbanCard(item, m, router)),
      When(
        m.groupedByStatus[status].length === 0,
        Box(Text('拖拽卡片至此列，或点击右上 + 新建').font(12).muted())
          .padY(28)
          .padX(12)
          .radius(10)
          .css({ textAlign: 'center', border: '1px dashed var(--k-border)' })
      )
    ).css({ minHeight: 380 })
  )
    .id(`kanban-col-${status}`)
    .panel()
    .radius(12)
    // Reactive drop-zone border highlight + zero-boilerplate `.onDrop()`!
    .border(
      m.dragOverCol === status
        ? '2px dashed var(--k-primary)'
        : '1px solid var(--k-border)'
    )
    .onDragOver(() => m.hoverColumn(status))
    .onDragLeave(() => m.leaveColumn(status))
    .onDrop(() => m.dropToColumn(status));
}

function KanbanCard(
  item: ReactiveItem<Issue>,
  m: typeof FlowWorkspace,
  router: Router | null
) {
  return Column(
    { gap: 8, pad: 12 },
    Row(
      Row(
        { gap: 6 },
        Text(item.id)
          .font(11)
          .mono()
          .bold()
          .primary()
          .pointer()
          .click(() => router?.push(`/issue/${item.id}`)),
        Badge(priorityMeta(item.priority).label)
          .font(10)
          .border('none')
          .bg(priorityMeta(item.priority).bg)
          .color(priorityMeta(item.priority).color)
      ).middle(),
      Badge(`${item.points} SP`).font(10).mono()
    ).between(),

    Text(item.title)
      .font(13)
      .bold()
      .clamp(2)
      .pointer()
      .click(() => router?.push(`/issue/${item.id}`)),

    Row(
      Row(
        { gap: 6 },
        Badge(item.tag).font(10),
        Text(`👤 ${item.assignee}`).font(11).muted()
      ).middle(),

      Row(
        { gap: 4 },
        When(item.comments.length > 0, Text(`💬 ${item.comments.length}`).font(11).muted()),
        Button('流转 →')
          .ghost()
          .font(11)
          .padX(7)
          .padY(2)
          .click(() => m.advanceIssue(item.id))
      ).middle()
    ).between()
  )
    .id(`card-${item.id}`)
    .card()
    .opacity(m.draggingId === item.id ? 0.45 : 1)
    .hover({ translateY: -2, borderColor: 'var(--k-primary)' })
    .css({ cursor: 'grab' })
    .draggable()
    .onDragStart((e) => {
      e.dataTransfer?.setData('text/plain', item.id);
      m.startDrag(item.id);
    })
    .onDragEnd(m.endDrag);
}
