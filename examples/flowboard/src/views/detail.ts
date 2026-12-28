import {
  Badge,
  Button,
  Column,
  Divider,
  For,
  Form,
  Input,
  Option,
  Row,
  Select,
  Text,
  Textarea,
  When,
  createSignal,
  inject,
  view,
} from '@kanso/core';
import type { RouteContext } from '@kanso/router';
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

export function IssueDetailView(ctx: RouteContext<{ id: string }>) {
  return view(FlowWorkspace, (m) => {
    const router = inject(RouterToken);
    const commentDraft = createSignal('');

    return Column(
      { gap: 16, pad: 24 },
      Row(
        Button('← 返回看板').secondary().click(() => router?.push('/board')),
        Badge(() => `路由参数 id = ${ctx.params().id}`).mono()
      ).between(),

      When(
        () => m.issues.some((i) => i.id === ctx.params().id),
        () => {
          const getIssue = () => m.issues.find((i) => i.id === ctx.params().id)!;

          return Row(
            { gap: 20, align: 'start', wrap: true },
            // Left Main Content: Title, Description, Comment Thread
            Column(
              { gap: 16, pad: 20 },
              Row(
                Badge(() => getIssue().id).primary().mono(),
                Text(() => `最后更新：${getIssue().updatedAt}`).font(12).muted()
              ).between(),

              Input()
                .font(18)
                .bold()
                .fullWidth()
                .value(() => getIssue().title)
                .onChange((val) => {
                  if (val.trim()) m.updateIssueField(getIssue().id, 'title', val.trim());
                }),

              Column(
                { gap: 6 },
                Text('任务描述与验收标准').font(12).bold().muted(),
                Textarea()
                  .rows(4)
                  .fullWidth()
                  .value(() => getIssue().description)
                  .onChange((val) => m.updateIssueField(getIssue().id, 'description', val))
              ),

              Divider(),

              // Comment Thread
              Column(
                { gap: 10 },
                Text(() => `协同讨论 (${getIssue().comments.length})`).font(14).bold(),

                For(
                  () => getIssue().comments,
                  (c) =>
                    Column(
                      { gap: 4, pad: 12 },
                      Row(
                        Text(c.author).font(12).bold(),
                        Text(c.time).font(11).mono().muted()
                      ).between(),
                      Text(c.text).font(13)
                    ).panel()
                ),

                Form(
                  Row(
                    { gap: 8 },
                    Input()
                      .id('detail-comment-input')
                      .grow()
                      .placeholder('输入进展评论，按回车发送…')
                      .value(commentDraft)
                      .onInput((v) => commentDraft.set(v)),
                    Button('发表评论').id('detail-comment-submit').type('submit').primary()
                  )
                ).onSubmit(() => {
                  const text = commentDraft().trim();
                  if (text) {
                    m.addComment(getIssue().id, text);
                    commentDraft.set('');
                  }
                })
              )
            )
              .card()
              .grow(),

            // Right Metadata Inspector Panel
            Column(
              { gap: 12, pad: 18 },
              Text('属性面板').font(14).bold(),
              Divider(),

              Column(
                { gap: 4 },
                Text('当前状态').font(12).muted(),
                Select()
                  .fullWidth()
                  .value(() => getIssue().status)
                  .onChange((v) => m.moveIssueStatus(getIssue().id, v as IssueStatus))
                  .children(...STATUS_COLUMNS.map((s) => Option(s.id, s.label)))
              ),

              Column(
                { gap: 4 },
                Text('优先级').font(12).muted(),
                Select()
                  .fullWidth()
                  .value(() => getIssue().priority)
                  .onChange((v) => m.updateIssueField(getIssue().id, 'priority', v as IssuePriority))
                  .children(...PRIORITIES.map((p) => Option(p.id, p.label)))
              ),

              Column(
                { gap: 4 },
                Text('负责人').font(12).muted(),
                Select()
                  .fullWidth()
                  .value(() => getIssue().assignee)
                  .onChange((v) => m.updateIssueField(getIssue().id, 'assignee', v))
                  .children(...ASSIGNEES.map((a) => Option(a, a)))
              ),

              Column(
                { gap: 4 },
                Text('领域标签').font(12).muted(),
                Select()
                  .fullWidth()
                  .value(() => getIssue().tag)
                  .onChange((v) => m.updateIssueField(getIssue().id, 'tag', v))
                  .children(...TAGS.map((t) => Option(t, t)))
              )
            )
              .width(260)
              .shrink(0)
              .card()
          );
        },
        () =>
          Column(
            { align: 'center', gap: 10, pad: 48 },
            Text('未找到该任务编号').heading(2),
            Button('返回看板首页').primary().click(() => router?.push('/board'))
          ).card()
      )
    );
  })();
}
