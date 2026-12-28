import {
  Badge,
  Box,
  Column,
  For,
  Grid,
  Row,
  Spacer,
  Text,
  view,
} from '@kanso/core';
import { sparklineDirective } from '@kanso/ui';
import { FlowWorkspace } from '../models/workspace';

export const AnalyticsView = view(FlowWorkspace, (m) =>
  Column(
    { gap: 18, pad: 24 },
    Column(
      { gap: 2 },
      Text('团队效能与研发负载洞察').heading(2),
      Text('所有指标均由扁平 model 中的原生 get 派生信号实时惰性计算，拖拽或编辑任务后 0ms 同步')
        .font(12)
        .muted()
    ),

    // 1. Top 4 KPI Cards
    Grid(
      { cols: 4, gap: 14 },
      KpiCard('迭代完成率', () => `${m.metrics.completionPct}%`, () => `已交付 ${m.metrics.doneCount} / ${m.metrics.total} 项`, '#10b981'),
      KpiCard('故事点吞吐', () => `${m.metrics.donePoints} SP`, () => `总规划 ${m.metrics.totalPoints} SP`, '#6366f1'),
      KpiCard('P0 紧急待办', () => `${m.metrics.urgentOpenCount} 项`, () => '需本迭代优先清零', '#ef4444'),
      KpiCard('协同审计动态', () => `${m.activities.length} 条`, () => '已同步至 localStorage', '#f59e0b')
    ),

    // 1.5 Native Canvas 2D Velocity Sparkline powered by `.use(sparklineDirective)`
    Column(
      { gap: 8, pad: 18 },
      Row(
        Text('迭代燃尽与交付速率趋势 (Canvas .use 指令直连)').font(14).bold(),
        Spacer(),
        Badge(() => `当前达成 ${m.metrics.completionPct}%`).pill().primary().font(11)
      ).middle(),
      Box()
        .as('canvas')
        .fullWidth()
        .height(76)
        .use(sparklineDirective, () => ({
          values: [
            18,
            24,
            21,
            32,
            38,
            Math.max(12, m.metrics.donePoints * 4),
            Math.max(15, m.metrics.completionPct),
          ],
          color: '#6366f1',
          fillOpacity: 0.2,
        }))
    ).card(),

    // 2. Workload Bars + Activity Stream
    Grid(
      { cols: 2, gap: 16 },
      // Member Workload Distribution
      Column(
        { gap: 12, pad: 18 },
        Text('成员故事点负载与交付分布').font(15).bold(),
        For(m.metrics.byAssignee, 'name', (row) =>
          Column(
            { gap: 6 },
            Row(
              Text(`👤 ${row.name}`).font(13).bold(),
              Text(`${row.donePts} / ${row.pts} SP（${row.count} 项）`).font(12).mono().muted()
            ).between(),
            Box(
              Box()
                .height(8)
                .pill()
                .bg('linear-gradient(90deg, #6366f1, #8b5cf6)')
                .css({
                  width: `${Math.min(100, Math.round((row.pts / Math.max(1, m.metrics.totalPoints)) * 180))}%`,
                  transition: 'width 0.25s ease',
                })
            )
              .fullWidth()
              .height(8)
              .pill()
              .bg('var(--k-subtle)')
              .overflowHidden()
          )
        )
      ).card(),

      // Live Audit Activity Stream
      Column(
        { gap: 10, pad: 18 },
        Row(
          Text('实时协同动态流').font(15).bold(),
          Badge('Live Signal').font(10).mono()
        ).between(),
        Column(
          { gap: 8 },
          For(m.activities, (act) =>
            Row(
              Row(
                { gap: 8 },
                Badge(act.actor).font(10),
                Text(act.summary).font(12)
              ).middle(),
              Text(act.time).font(11).mono().muted()
            )
              .between()
              .panel()
              .padX(12)
              .padY(8)
          )
        )
          .maxHeight(250)
          .scrollY()
      ).card()
    )
  )
);

function KpiCard(
  label: string,
  valueFn: () => string,
  subFn: () => string,
  accentColor: string
) {
  return Column(
    { gap: 6, pad: 16 },
    Text(label).font(12).muted(),
    Text(valueFn).font(28).bold().mono().tabular().color(accentColor),
    Text(subFn).font(11).muted()
  ).card();
}
