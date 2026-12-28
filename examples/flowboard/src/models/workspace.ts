import { createToken, model, toggleTheme } from '@kanso/core';
import type { Router } from '@kanso/router';

export type IssueStatus = 'backlog' | 'todo' | 'doing' | 'done';
export type IssuePriority = 'urgent' | 'high' | 'medium' | 'low';

export interface IssueComment {
  id: string;
  author: string;
  text: string;
  time: string;
}

export interface Issue {
  id: string;
  title: string;
  description: string;
  status: IssueStatus;
  priority: IssuePriority;
  assignee: string;
  tag: string;
  points: number;
  updatedAt: string;
  comments: IssueComment[];
}

export interface ActivityItem {
  id: string;
  actor: string;
  summary: string;
  time: string;
}

export const STATUS_COLUMNS: Array<{ id: IssueStatus; label: string; dot: string }> = [
  { id: 'backlog', label: '待规划', dot: '#64748b' },
  { id: 'todo', label: '待处理', dot: '#3b82f6' },
  { id: 'doing', label: '进行中', dot: '#f59e0b' },
  { id: 'done', label: '已完成', dot: '#10b981' },
];

export const PRIORITIES: Array<{ id: IssuePriority; label: string; color: string; bg: string }> = [
  { id: 'urgent', label: 'P0 紧急', color: '#ef4444', bg: 'rgba(239,68,68,0.14)' },
  { id: 'high', label: 'P1 高优', color: '#f97316', bg: 'rgba(249,115,22,0.14)' },
  { id: 'medium', label: 'P2 常规', color: '#3b82f6', bg: 'rgba(59,130,246,0.14)' },
  { id: 'low', label: 'P3 低优', color: '#64748b', bg: 'rgba(100,116,139,0.14)' },
];

export const ASSIGNEES = ['林哲', '苏晴', '陈默', 'AI Agent'];
export const TAGS = ['架构', '编译器', '体验', 'SSR', '性能'];

export function priorityMeta(p: IssuePriority) {
  return PRIORITIES.find((x) => x.id === p) ?? PRIORITIES[2];
}

export function statusMeta(s: IssueStatus) {
  return STATUS_COLUMNS.find((x) => x.id === s) ?? STATUS_COLUMNS[1];
}

const INITIAL_ISSUES: Issue[] = [
  {
    id: 'FLOW-101',
    title: '落地 Oxc 编译期自动响应式包裹，消除手写 () => 样板',
    description: '对 Text、Badge、When、For 以及动态属性修饰器在构建期自动包裹信号函数，保持运行时 < 3KB。',
    status: 'done',
    priority: 'urgent',
    assignee: '林哲',
    tag: '编译器',
    points: 5,
    updatedAt: '10 分钟前',
    comments: [
      { id: 'c1', author: '苏晴', text: '实测淘宝与工作台代码量减少约 30%，可读性提升非常明显！', time: '09:40' },
    ],
  },
  {
    id: 'FLOW-102',
    title: '设计 Python 说话式扁平 model 对象语法（原生 get 与方法）',
    description: '支持在单个对象字面量中直接编写状态字段、get 计算属性与普通动作方法，自动绑定 this 与 batch。',
    status: 'done',
    priority: 'high',
    assignee: '林哲',
    tag: '架构',
    points: 5,
    updatedAt: '8 分钟前',
    comments: [],
  },
  {
    id: 'FLOW-103',
    title: '看板跨列原生拖拽（Drag & Drop）免 preventDefault 陷阱封装',
    description: '为 ViewBuilder 增加 .draggable() 与 .onDrop()，编译器自动兜底 dragover preventDefault。',
    status: 'doing',
    priority: 'urgent',
    assignee: '陈默',
    tag: '体验',
    points: 3,
    updatedAt: '刚刚',
    comments: [
      { id: 'c2', author: '陈默', text: '已支持响应式虚线高亮边框，拖拽手感很跟手。', time: '14:15' },
    ],
  },
  {
    id: 'FLOW-104',
    title: '表格视图行内双击重命名 + .autofocus() 原生焦点接管',
    description: '双击任务标题原地切换为 Input 并自动聚焦，支持 Enter 保存、Esc 取消、失焦自动提交。',
    status: 'doing',
    priority: 'high',
    assignee: '苏晴',
    tag: '体验',
    points: 3,
    updatedAt: '5 分钟前',
    comments: [],
  },
  {
    id: 'FLOW-105',
    title: '边缘流式 SSR 岛屿在弱网环境下的首屏水合压测',
    description: '验证 @kanso/ssr hydrateIslands 在 100ms 延迟下首次点击事件重放与焦点零丢失表现。',
    status: 'todo',
    priority: 'high',
    assignee: 'AI Agent',
    tag: 'SSR',
    points: 5,
    updatedAt: '25 分钟前',
    comments: [],
  },
  {
    id: 'FLOW-106',
    title: '全局 ⌘K 命令面板支持键盘上下键导航与瞬时路由跳转',
    description: '在任意页面按 Cmd+K / Ctrl+K 呼出，支持模糊检索全部任务与快捷指令。',
    status: 'todo',
    priority: 'medium',
    assignee: '苏晴',
    tag: '体验',
    points: 2,
    updatedAt: '1 小时前',
    comments: [],
  },
  {
    id: 'FLOW-107',
    title: '10 万行 VirtualList 支持动态行高预估与键盘滚动定位',
    description: '在保持 14 个池化 DOM 节点恒定内存的前提下，扩展可变高度估算缓存。',
    status: 'backlog',
    priority: 'medium',
    assignee: '陈默',
    tag: '性能',
    points: 8,
    updatedAt: '2 小时前',
    comments: [],
  },
  {
    id: 'FLOW-108',
    title: '编写第三方图表库（Canvas / ECharts）通过 .ref() 挂载示例',
    description: '展示零虚拟 DOM 架构下如何用 .ref(el => chart.mount(el)) 无缝接入任意原生 DOM 生态库。',
    status: 'backlog',
    priority: 'low',
    assignee: 'AI Agent',
    tag: '架构',
    points: 2,
    updatedAt: '昨天',
    comments: [],
  },
];

const INITIAL_ACTIVITIES: ActivityItem[] = [
  { id: 'a1', actor: '林哲', summary: '完成 FLOW-102「Python 说话式扁平 model 语法」', time: '09:42' },
  { id: 'a2', actor: '苏晴', summary: '将 FLOW-104 推进至「进行中」', time: '11:20' },
  { id: 'a3', actor: '陈默', summary: '在 FLOW-103 补充了原生拖拽交互说明', time: '14:15' },
];

// Zero-<Provider> lexical scope token for deep router injection
export const RouterToken = createToken<Router | null>(null);

// Component-local scoped model blueprint: each Kanban column creates its own independent instance!
export const ColumnQuickDraft = model({
  open: false,
  title: '',
  priority: 'medium' as IssuePriority,

  toggle() {
    this.open = !this.open;
    if (!this.open) this.title = '';
  },
  setTitle(v: string) {
    this.title = v;
  },
  setPriority(p: string) {
    this.priority = p as IssuePriority;
  },
  reset() {
    this.open = false;
    this.title = '';
    this.priority = 'medium';
  },
});

export interface WorkspaceMetrics {
  total: number;
  doneCount: number;
  completionPct: number;
  totalPoints: number;
  donePoints: number;
  urgentOpenCount: number;
  byAssignee: Array<{ name: string; count: number; pts: number; donePts: number }>;
  byPriority: Array<{ id: IssuePriority; label: string; color: string; bg: string; count: number }>;
}
export interface CommandEntry {
  id: string;
  badge: string;
  label: string;
  hint: string;
  kind: 'route' | 'issue' | 'action';
  target: string;
}

// Detached Workspace State Graph with automatic localStorage persistence!
export const FlowWorkspace = model({
  issues: INITIAL_ISSUES,
  activities: INITIAL_ACTIVITIES,
  nextSeq: 109,

  // Filter & Selection state
  keyword: '',
  filterPriority: 'all' as 'all' | IssuePriority,
  filterAssignee: 'all',
  selectedIds: [] as string[],

  // Drag & Drop Kanban state
  draggingId: null as string | null,
  dragOverCol: null as IssueStatus | null,

  // Inline Double-Click Title Editing state
  editingId: null as string | null,
  editingDraft: '',

  // ⌘K Command Palette state
  cmdOpen: false,
  cmdQuery: '',
  cmdCursor: 0,

  // Create Issue Dialog & Toast state
  createOpen: false,
  newTitle: '',
  newDesc: '',
  newStatus: 'todo' as IssueStatus,
  newPriority: 'high' as IssuePriority,
  newAssignee: '林哲',
  newTag: '体验',
  newPoints: 3,
  formError: '',
  toast: '',

  // --- Pythonic `get` Derived Computations ---
  get filteredIssues(): Issue[] {
    const kw = this.keyword.trim().toLowerCase();
    return this.issues.filter((it) => {
      if (this.filterPriority !== 'all' && it.priority !== this.filterPriority) return false;
      if (this.filterAssignee !== 'all' && it.assignee !== this.filterAssignee) return false;
      if (kw) {
        return (
          it.id.toLowerCase().includes(kw) ||
          it.title.toLowerCase().includes(kw) ||
          it.tag.toLowerCase().includes(kw) ||
          it.assignee.toLowerCase().includes(kw)
        );
      }
      return true;
    });
  },

  get groupedByStatus(): Record<IssueStatus, Issue[]> {
    const out: Record<IssueStatus, Issue[]> = {
      backlog: [],
      todo: [],
      doing: [],
      done: [],
    };
    for (const it of this.filteredIssues) {
      out[it.status].push(it);
    }
    return out;
  },

  get allFilteredSelected(): boolean {
    return (
      this.filteredIssues.length > 0 &&
      this.filteredIssues.every((it) => this.selectedIds.includes(it.id))
    );
  },

  get metrics(): WorkspaceMetrics {
    const total = this.issues.length;
    const doneList = this.issues.filter((i) => i.status === 'done');
    const doneCount = doneList.length;
    const completionPct = total === 0 ? 0 : Math.round((doneCount / total) * 100);
    const totalPoints = this.issues.reduce((s, i) => s + i.points, 0);
    const donePoints = doneList.reduce((s, i) => s + i.points, 0);
    const urgentOpenCount = this.issues.filter(
      (i) => i.priority === 'urgent' && i.status !== 'done'
    ).length;

    const byAssignee = ASSIGNEES.map((name) => {
      const owned = this.issues.filter((i) => i.assignee === name);
      const pts = owned.reduce((s, i) => s + i.points, 0);
      const donePts = owned.filter((i) => i.status === 'done').reduce((s, i) => s + i.points, 0);
      return { name, count: owned.length, pts, donePts };
    });

    const byPriority = PRIORITIES.map((p) => ({
      ...p,
      count: this.issues.filter((i) => i.priority === p.id).length,
    }));

    return {
      total,
      doneCount,
      completionPct,
      totalPoints,
      donePoints,
      urgentOpenCount,
      byAssignee,
      byPriority,
    };
  },

  get commandEntries(): CommandEntry[] {
    const baseCommands: CommandEntry[] = [
      { id: 'cmd-new', badge: '新建', label: '创建新研发任务…', hint: '打开新建弹窗', kind: 'action', target: 'new' },
      { id: 'cmd-board', badge: '视图', label: '切换到：敏捷拖拽看板', hint: '#/board', kind: 'route', target: '/board' },
      { id: 'cmd-list', badge: '视图', label: '切换到：列表编排与行内编辑', hint: '#/list', kind: 'route', target: '/list' },
      { id: 'cmd-analytics', badge: '视图', label: '切换到：团队效能与负载洞察', hint: '#/analytics', kind: 'route', target: '/analytics' },
      { id: 'cmd-theme', badge: '偏好', label: '切换深色 / 浅色外观主题', hint: 'Theme', kind: 'action', target: 'theme' },
    ];

    const issueEntries: CommandEntry[] = this.issues.map((it) => ({
      id: `iss-${it.id}`,
      badge: it.id,
      label: it.title,
      hint: `${statusMeta(it.status).label} · ${it.assignee}`,
      kind: 'issue',
      target: `/issue/${it.id}`,
    }));

    const q = this.cmdQuery.trim().toLowerCase();
    const all = [...baseCommands, ...issueEntries];
    if (!q) return all.slice(0, 9);
    return all.filter(
      (c) =>
        c.label.toLowerCase().includes(q) ||
        c.badge.toLowerCase().includes(q) ||
        c.hint.toLowerCase().includes(q)
    );
  },

  // --- Pythonic Auto-Bound & Batched Action Methods ---
  notify(msg: string) {
    this.toast = msg;
    setTimeout(() => {
      if (this.toast === msg) this.toast = '';
    }, 2400);
  },

  logActivity(actor: string, summary: string) {
    const now = new Date().toTimeString().slice(0, 5);
    this.activities = [
      { id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, actor, summary, time: now },
      ...this.activities,
    ].slice(0, 20);
  },

  setKeyword(v: string) {
    this.keyword = v;
  },
  setFilterPriority(p: string) {
    this.filterPriority = p as 'all' | IssuePriority;
  },
  setFilterAssignee(a: string) {
    this.filterAssignee = this.filterAssignee === a ? 'all' : a;
  },
  clearFilters() {
    this.keyword = '';
    this.filterPriority = 'all';
    this.filterAssignee = 'all';
  },

  // Kanban Drag & Drop
  startDrag(issueId: string) {
    this.draggingId = issueId;
  },
  endDrag() {
    this.draggingId = null;
    this.dragOverCol = null;
  },
  hoverColumn(status: IssueStatus) {
    if (this.dragOverCol !== status) this.dragOverCol = status;
  },
  leaveColumn(status: IssueStatus) {
    if (this.dragOverCol === status) this.dragOverCol = null;
  },
  dropToColumn(status: IssueStatus) {
    const id = this.draggingId;
    this.draggingId = null;
    this.dragOverCol = null;
    if (id) this.moveIssueStatus(id, status);
  },

  moveIssueStatus(issueId: string, nextStatus: IssueStatus) {
    const target = this.issues.find((i) => i.id === issueId);
    if (!target || target.status === nextStatus) return;
    this.issues = this.issues.map((i) =>
      i.id === issueId ? { ...i, status: nextStatus, updatedAt: '刚刚' } : i
    );
    const label = statusMeta(nextStatus).label;
    this.logActivity('你', `将 ${issueId} 状态流转至「${label}」`);
    this.notify(`${issueId} 已流转至「${label}」`);
  },

  advanceIssue(issueId: string) {
    const order: IssueStatus[] = ['backlog', 'todo', 'doing', 'done'];
    const cur = this.issues.find((i) => i.id === issueId);
    if (!cur) return;
    const idx = order.indexOf(cur.status);
    const next = order[(idx + 1) % order.length];
    this.moveIssueStatus(issueId, next);
  },

  updateIssueField<K extends keyof Issue>(issueId: string, field: K, value: Issue[K]) {
    this.issues = this.issues.map((i) =>
      i.id === issueId ? { ...i, [field]: value, updatedAt: '刚刚' } : i
    );
    this.logActivity('你', `更新了 ${issueId} 的 ${String(field)}`);
  },

  // Inline Double-Click Editing
  startInlineEdit(issue: Issue) {
    this.editingId = issue.id;
    this.editingDraft = issue.title;
  },
  setEditingDraft(val: string) {
    this.editingDraft = val;
  },
  commitInlineEdit() {
    const id = this.editingId;
    if (!id) return;
    const clean = this.editingDraft.trim();
    this.editingId = null;
    if (!clean) return;
    const prev = this.issues.find((i) => i.id === id);
    if (prev && prev.title !== clean) {
      this.updateIssueField(id, 'title', clean);
      this.notify(`已重命名 ${id}`);
    }
  },
  cancelInlineEdit() {
    this.editingId = null;
    this.editingDraft = '';
  },

  // Quick Add from Per-Column Local Draft Model
  quickCreateInColumn(status: IssueStatus, rawTitle: string, priority: IssuePriority): boolean {
    const clean = rawTitle.trim();
    if (!clean) return false;
    const code = `FLOW-${this.nextSeq}`;
    this.nextSeq += 1;
    const created: Issue = {
      id: code,
      title: clean,
      description: '通过看板列内快捷创建，点击进入详情页可补充验收标准。',
      status,
      priority,
      assignee: '林哲',
      tag: '体验',
      points: 2,
      updatedAt: '刚刚',
      comments: [],
    };
    this.issues = [created, ...this.issues];
    this.logActivity('你', `在「${statusMeta(status).label}」快捷创建了 ${code}`);
    this.notify(`已创建 ${code}：${clean}`);
    return true;
  },

  // Full Create Issue Modal
  openCreateModal(defaultStatus: IssueStatus = 'todo') {
    this.newStatus = defaultStatus;
    this.newTitle = '';
    this.newDesc = '';
    this.newPriority = 'high';
    this.formError = '';
    this.createOpen = true;
  },
  closeCreateModal() {
    this.createOpen = false;
    this.formError = '';
  },
  submitCreateModal(): string | null {
    const title = this.newTitle.trim();
    if (title.length < 2) {
      this.formError = '任务标题至少需要 2 个字符';
      return null;
    }
    const code = `FLOW-${this.nextSeq}`;
    this.nextSeq += 1;
    const created: Issue = {
      id: code,
      title,
      description: this.newDesc.trim() || '暂无详细描述。',
      status: this.newStatus,
      priority: this.newPriority,
      assignee: this.newAssignee,
      tag: this.newTag,
      points: this.newPoints,
      updatedAt: '刚刚',
      comments: [],
    };
    this.issues = [created, ...this.issues];
    this.createOpen = false;
    this.formError = '';
    this.logActivity('你', `新建了任务 ${code}「${title}」`);
    this.notify(`已创建任务 ${code}`);
    return code;
  },

  // Comment Thread on Detail View
  addComment(issueId: string, rawText: string) {
    const text = rawText.trim();
    if (!text) return;
    const time = new Date().toTimeString().slice(0, 5);
    this.issues = this.issues.map((i) =>
      i.id === issueId
        ? {
            ...i,
            updatedAt: '刚刚',
            comments: [
              ...i.comments,
              { id: `c-${Date.now()}`, author: '林哲', text, time },
            ],
          }
        : i
    );
    this.logActivity('林哲', `评论了 ${issueId}：${text.slice(0, 18)}`);
  },

  // Bulk Selection & Batch Actions in List View
  toggleSelect(id: string) {
    this.selectedIds = this.selectedIds.includes(id)
      ? this.selectedIds.filter((x) => x !== id)
      : [...this.selectedIds, id];
  },
  toggleSelectAll() {
    if (this.allFilteredSelected) {
      this.selectedIds = [];
    } else {
      this.selectedIds = this.filteredIssues.map((i) => i.id);
    }
  },
  clearSelection() {
    this.selectedIds = [];
  },
  bulkSetStatus(status: IssueStatus) {
    const count = this.selectedIds.length;
    if (!count) return;
    const set = new Set(this.selectedIds);
    this.issues = this.issues.map((i) =>
      set.has(i.id) ? { ...i, status, updatedAt: '刚刚' } : i
    );
    this.selectedIds = [];
    const label = statusMeta(status).label;
    this.logActivity('你', `批量将 ${count} 项任务流转至「${label}」`);
    this.notify(`已批量更新 ${count} 项任务为「${label}」`);
  },
  bulkDelete() {
    const count = this.selectedIds.length;
    if (!count) return;
    const set = new Set(this.selectedIds);
    this.issues = this.issues.filter((i) => !set.has(i.id));
    this.selectedIds = [];
    this.logActivity('你', `批量归档删除了 ${count} 项任务`);
    this.notify(`已删除 ${count} 项任务`);
  },

  // ⌘K Command Palette
  openCmd() {
    this.cmdOpen = true;
    this.cmdQuery = '';
    this.cmdCursor = 0;
  },
  closeCmd() {
    this.cmdOpen = false;
  },
  setCmdQuery(q: string) {
    this.cmdQuery = q;
    this.cmdCursor = 0;
  },
  moveCmdCursor(delta: number) {
    const len = this.commandEntries.length;
    if (!len) return;
    this.cmdCursor = (this.cmdCursor + delta + len) % len;
  },
  executeCommandEntry(entry: CommandEntry | undefined, router: Router | null) {
    if (!entry) return;
    this.cmdOpen = false;
    if (entry.kind === 'route' || entry.kind === 'issue') {
      router?.push(entry.target);
    } else if (entry.target === 'new') {
      this.openCreateModal('todo');
    } else if (entry.target === 'theme') {
      toggleTheme();
    }
  },

  resetDemoData() {
    this.issues = INITIAL_ISSUES;
    this.activities = INITIAL_ACTIVITIES;
    this.nextSeq = 109;
    this.selectedIds = [];
    this.clearFilters();
    this.notify('已重置为初始演示数据（已自动同步至 localStorage）');
  },
}).persist('kanso-flowboard-v1', {
  pick: ['issues', 'activities', 'nextSeq'],
});
