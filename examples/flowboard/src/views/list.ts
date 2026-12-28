import {
  Badge,
  Button,
  Checkbox,
  Column,
  For,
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
  FlowWorkspace,
  PRIORITIES,
  RouterToken,
  STATUS_COLUMNS,
  type Issue,
  type IssuePriority,
  type IssueStatus,
} from '../models/workspace';

export const IssueListView = view(FlowWorkspace, (m) => {
  const router = inject(RouterToken);

  return Column(
    { gap: 14, pad: 24 },
    Row(
      Column(
        { gap: 2 },
        Text('列表编排与行内双击编辑').heading(2),
        Text('双击任意任务标题即可原地重命名（Enter 保存 / Esc 取消 / 失焦自动提交），勾选支持批量流转')
          .font(12)
          .muted()
      ),
      Button('+ 新建任务').primary().click(() => m.openCreateModal('todo'))
    ).between(),

    // Contextual Bulk Action Bar when rows are selected
    When(
      m.selectedIds.length > 0,
      Row(
        { gap: 10, wrap: true },
        Badge(`已勾选 ${m.selectedIds.length} 项`).primary(),
        Button('批量转为「进行中」').secondary().click(() => m.bulkSetStatus('doing')),
        Button('批量标记「已完成」').primary().click(() => m.bulkSetStatus('done')),
        Button('批量删除').danger().click(m.bulkDelete),
        Spacer(),
        Button('取消选择').ghost().click(m.clearSelection)
      )
        .middle()
        .card()
        .padX(16)
        .padY(10)
        .border('1px solid var(--k-primary)')
    ),

    // Table Container
    Column(
      { gap: 0 },
      // Table Header
      Row(
        { gap: 12 },
        Checkbox().checked(m.allFilteredSelected).onChange(m.toggleSelectAll),
        Text('编号').width(86).font(12).bold().muted(),
        Text('任务标题（双击原地编辑）').grow().font(12).bold().muted(),
        Text('状态').width(116).font(12).bold().muted(),
        Text('优先级').width(116).font(12).bold().muted(),
        Text('负责人').width(84).font(12).bold().muted(),
        Text('详情').width(56).font(12).bold().muted()
      )
        .middle()
        .padX(16)
        .padY(10)
        .bg('var(--k-panel)')
        .border('1px solid var(--k-border)'),

      // Keyed Rows (`For`)
      When(
        m.filteredIssues.length > 0,
        For(m.filteredIssues, (item) => IssueTableRow(item, m, router)),
        Column(
          { align: 'center', gap: 8, pad: 40 },
          Text('没有符合筛选条件的任务').bold(),
          Button('清空筛选条件').secondary().click(m.clearFilters)
        )
      )
    )
      .card()
      .overflowHidden()
  );
});

function IssueTableRow(
  item: ReactiveItem<Issue>,
  m: typeof FlowWorkspace,
  router: Router | null
) {
  return Row(
    { gap: 12 },
    Checkbox()
      .checked(m.selectedIds.includes(item.id))
      .onChange(() => m.toggleSelect(item.id)),

    Text(item.id)
      .width(86)
      .font(12)
      .mono()
      .bold()
      .primary()
      .pointer()
      .click(() => router?.push(`/issue/${item.id}`)),

    // Double-Click Inline Editable Title Cell (`.dblclick()` + `.autofocus()` + `.onBlur()`)
    Column(
      { gap: 0 },
      When(
        m.editingId === item.id,
        Input()
          .id(`inline-edit-${item.id}`)
          .fullWidth()
          .value(m.editingDraft)
          .autofocus()
          .onInput(m.setEditingDraft)
          .onBlur(m.commitInlineEdit)
          .onKeyDown((e) => {
            if (e.key === 'Enter') m.commitInlineEdit();
            if (e.key === 'Escape') m.cancelInlineEdit();
          }),
        Row(
          { gap: 8 },
          Text(item.title)
            .id(`row-title-${item.id}`)
            .font(13)
            .bold()
            .clamp(1)
            .pointer()
            .dblclick(() => m.startInlineEdit(item())),
          Badge(item.tag).font(10)
        ).middle()
      )
    ).grow(),

    // Live Inline Status Select
    Select()
      .width(116)
      .value(item.status)
      .onChange((val) => m.moveIssueStatus(item.id, val as IssueStatus))
      .children(...STATUS_COLUMNS.map((s) => Option(s.id, s.label))),

    // Live Inline Priority Select
    Select()
      .width(116)
      .value(item.priority)
      .onChange((val) => m.updateIssueField(item.id, 'priority', val as IssuePriority))
      .children(...PRIORITIES.map((p) => Option(p.id, p.label))),

    Text(item.assignee).width(84).font(12).muted(),

    Button('查看')
      .width(56)
      .ghost()
      .font(12)
      .padX(8)
      .padY(4)
      .click(() => router?.push(`/issue/${item.id}`))
  )
    .middle()
    .padX(16)
    .padY(10)
    .border('1px solid var(--k-border)')
    .bg(m.selectedIds.includes(item.id) ? 'var(--k-subtle)' : 'transparent');
}
