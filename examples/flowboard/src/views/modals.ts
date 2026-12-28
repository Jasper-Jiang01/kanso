import {
  Badge,
  Box,
  Button,
  Column,
  Dialog,
  Divider,
  For,
  Form,
  Input,
  Option,
  Portal,
  Row,
  Select,
  Text,
  Textarea,
  When,
  inject,
  view,
} from '@kanso/core';
import {
  ASSIGNEES,
  FlowWorkspace,
  PRIORITIES,
  RouterToken,
  STATUS_COLUMNS,
  TAGS,
  type IssuePriority,
  type IssueStatus,
} from '../models/workspace';

export const CommandPaletteDialog = view(FlowWorkspace, (m) => {
  const router = inject(RouterToken);

  return Dialog({
    open: m.cmdOpen,
    onClose: m.closeCmd,
    title: '全局命令面板 (⌘K)',
    content: () =>
      Column(
        { gap: 10 },
        Input()
          .id('cmd-palette-input')
          .fullWidth()
          .placeholder('输入任务编号（如 FLOW-103）、关键词或快捷操作（↑↓ 选择，Enter 执行）…')
          .value(m.cmdQuery)
          .autofocus()
          .onInput(m.setCmdQuery)
          .onKeyDown((e) => {
            if (e.key === 'ArrowDown') {
              e.preventDefault();
              m.moveCmdCursor(1);
            } else if (e.key === 'ArrowUp') {
              e.preventDefault();
              m.moveCmdCursor(-1);
            } else if (e.key === 'Enter') {
              e.preventDefault();
              m.executeCommandEntry(m.commandEntries[m.cmdCursor], router);
            }
          }),

        Column(
          { gap: 4 },
          For(m.commandEntries, (entry, idx) =>
            Row(
              Row(
                { gap: 8 },
                Badge(entry.badge).font(10).mono(),
                Text(entry.label).font(13).clamp(1)
              ).middle(),
              Text(entry.hint).font(11).mono().muted()
            )
              .between()
              .padX(12)
              .padY(8)
              .radius(8)
              .pointer()
              .bg(m.cmdCursor === idx() ? 'var(--k-subtle)' : 'transparent')
              .click(() => m.executeCommandEntry(entry(), router))
          ),
          When(
            m.commandEntries.length === 0,
            Text('未匹配到相关指令或任务').font(12).muted().pad(16).center()
          )
        )
          .maxHeight(280)
          .scrollY(),

        Divider(),
        Row(
          Text('↑↓ 移动光标 · Enter 立即跳转/执行 · Esc 关闭').font(11).muted(),
          Button('关闭').ghost().font(11).click(m.closeCmd)
        ).between()
      ),
  });
});

export const CreateIssueDialog = view(FlowWorkspace, (m) => {
  const router = inject(RouterToken);

  return Dialog({
    open: m.createOpen,
    onClose: m.closeCreateModal,
    title: '新建研发任务',
    content: () =>
      Form(
        { gap: 12 },
        Row(
          Text('✨ 新建研发任务').font(16).bold(),
          Button('✕').ghost().click(m.closeCreateModal)
        ).between(),

        Column(
          { gap: 4 },
          Text('任务标题 *').font(12).bold(),
          Input()
            .id('new-issue-title')
            .fullWidth()
            .placeholder('例如：支持 WebSocket 协同光标实时广播…')
            .value(m.newTitle)
            .autofocus()
            .onInput((v) => {
              m.newTitle = v;
            })
        ),

        Column(
          { gap: 4 },
          Text('详细描述').font(12).bold(),
          Textarea()
            .id('new-issue-desc')
            .rows(3)
            .fullWidth()
            .placeholder('补充背景、技术方案或验收条件…')
            .value(m.newDesc)
            .onInput((v) => {
              m.newDesc = v;
            })
        ),

        Row(
          { gap: 10 },
          Column(
            { gap: 4 },
            Text('初始状态').font(12).muted(),
            Select()
              .fullWidth()
              .value(m.newStatus)
              .onChange((v) => {
                m.newStatus = v as IssueStatus;
              })
              .children(...STATUS_COLUMNS.map((s) => Option(s.id, s.label)))
          ).grow(),

          Column(
            { gap: 4 },
            Text('优先级').font(12).muted(),
            Select()
              .fullWidth()
              .value(m.newPriority)
              .onChange((v) => {
                m.newPriority = v as IssuePriority;
              })
              .children(...PRIORITIES.map((p) => Option(p.id, p.label)))
          ).grow()
        ),

        Row(
          { gap: 10 },
          Column(
            { gap: 4 },
            Text('负责人').font(12).muted(),
            Select()
              .fullWidth()
              .value(m.newAssignee)
              .onChange((v) => {
                m.newAssignee = v;
              })
              .children(...ASSIGNEES.map((a) => Option(a, a)))
          ).grow(),

          Column(
            { gap: 4 },
            Text('标签').font(12).muted(),
            Select()
              .fullWidth()
              .value(m.newTag)
              .onChange((v) => {
                m.newTag = v;
              })
              .children(...TAGS.map((t) => Option(t, t)))
          ).grow()
        ),

        When(m.formError, Text(m.formError).font(12).danger().bold()),

        Divider(),

        Row(
          { gap: 8, justify: 'end' },
          Button('取消').secondary().click(m.closeCreateModal),
          Button('创建并查看').id('confirm-create-issue-btn').type('submit').primary()
        )
      ).onSubmit(() => {
        const createdCode = m.submitCreateModal();
        if (createdCode && router?.path() === '/analytics') {
          router.push('/board');
        }
      }),
  });
});

export const WorkspaceToastPortal = view(FlowWorkspace, (m) =>
  When(
    m.toast,
    Portal('body', () =>
      Box(Text(`⚡ ${m.toast}`).font(13).bold())
        .padX(16)
        .padY(9)
        .pill()
        .bg('#6366f1')
        .color('#ffffff')
        .shadow('0 10px 28px rgba(99,102,241,0.4)')
        .css({
          position: 'fixed',
          bottom: 24,
          left: '50%',
          transform: 'translateX(-50%)',
          zIndex: 9999,
        })
    )
  )
);
