import { model } from '@kanso/core';

export interface RowItem {
  id: number;
  name: string;
  group: string;
  score: number;
  hits: number;
}

export interface UserProfile {
  id: number;
  name: string;
  role: string;
  city: string;
  latencyMs: number;
}

const GROUPS = ['内核', '编译', '渲染', '调度', '平台'];
const USERS: Array<Omit<UserProfile, 'id' | 'latencyMs'>> = [
  { name: '林知夏', role: '架构师', city: '上海' },
  { name: '周屿白', role: '编译器工程师', city: '北京' },
  { name: '陈见微', role: '图形渲染工程师', city: '杭州' },
  { name: '苏言', role: '性能工程师', city: '深圳' },
  { name: '陆归', role: 'Web 标准研究员', city: '成都' },
];

function createRows(count: number): RowItem[] {
  const list: RowItem[] = new Array(count);
  for (let i = 0; i < count; i++) {
    list[i] = {
      id: i + 1,
      name: `节点-${String(i + 1).padStart(4, '0')}`,
      group: GROUPS[i % GROUPS.length],
      score: ((i * 37) % 100) + 1,
      hits: 0,
    };
  }
  return list;
}

// Detached State Graph: completely independent of DOM & component trees
export const WorkbenchModel = model({
  count: 2,
  userId: 1,
  abortedCount: 0,
  query: '',
  sortDesc: false,
  items: createRows(1000),
  lastPatchMs: 0,
  dialogOpen: false,
  triggerCrash: false,
  lastSubmission: '尚未提交表单',
})
  .derived((s) => ({
    // Diamond graph: count -> doubled, count -> tripled, doubled + tripled -> diamondSum
    doubled: () => s.count * 2,
    tripled: () => s.count * 3,
  }))
  .derived((s) => ({
    diamondSum: () => s.doubled + s.tripled,
    filteredItems: () => {
      const q = s.query.trim().toLowerCase();
      let list = q
        ? s.items.filter(
            (r) =>
              r.name.toLowerCase().includes(q) ||
              r.group.toLowerCase().includes(q) ||
              String(r.id) === q
          )
        : s.items;
      if (s.sortDesc) {
        list = [...list].sort((a, b) => b.score - a.score);
      }
      return list;
    },
    visibleCount: () => {
      const q = s.query.trim().toLowerCase();
      if (!q) return s.items.length;
      return s.items.filter(
        (r) =>
          r.name.toLowerCase().includes(q) ||
          r.group.toLowerCase().includes(q) ||
          String(r.id) === q
      ).length;
    },
  }))
  .resource(
    'user',
    (s) => s.userId,
    (id, { signal }) =>
      new Promise<UserProfile>((resolve, reject) => {
        const delay = 450;
        const timer = setTimeout(() => {
          const meta = USERS[(id - 1) % USERS.length];
          resolve({ id, ...meta, latencyMs: delay });
        }, delay);

        signal.addEventListener(
          'abort',
          () => {
            clearTimeout(timer);
            WorkbenchModel.abortedCount = WorkbenchModel.abortedCount + 1;
            reject(new DOMException('Aborted', 'AbortError'));
          },
          { once: true }
        );
      })
  )
  .actions((s) => ({
    inc: () => {
      s.count++;
    },
    dec: () => {
      s.count--;
    },
    resetCount: () => {
      s.count = 0;
    },
    nextUser: () => {
      s.userId = (s.userId % USERS.length) + 1;
    },
    burstUsers: () => {
      // Rapidly trigger 3 transitions — first 2 are automatically aborted via AbortSignal
      s.userId = (s.userId % USERS.length) + 1;
      setTimeout(() => {
        s.userId = (s.userId % USERS.length) + 1;
      }, 60);
      setTimeout(() => {
        s.userId = (s.userId % USERS.length) + 1;
      }, 120);
    },
    setQuery: (q: string) => {
      s.query = q;
    },
    toggleSort: () => {
      const t0 = performance.now();
      s.sortDesc = !s.sortDesc;
      queueMicrotask(() => {
        s.lastPatchMs = Number((performance.now() - t0).toFixed(2));
      });
    },
    reverseList: () => {
      const t0 = performance.now();
      s.items = [...s.items].reverse();
      queueMicrotask(() => {
        s.lastPatchMs = Number((performance.now() - t0).toFixed(2));
      });
    },
    bumpRow: (id: number) => {
      const t0 = performance.now();
      const idx = s.items.findIndex((r) => r.id === id);
      if (idx === -1) return;
      const next = [...s.items];
      const row = next[idx];
      next[idx] = { ...row, hits: row.hits + 1, score: row.score + 1 };
      s.items = next;
      queueMicrotask(() => {
        s.lastPatchMs = Number((performance.now() - t0).toFixed(2));
      });
    },
    openDialog: () => {
      s.dialogOpen = true;
    },
    closeDialog: () => {
      s.dialogOpen = false;
    },
    crashSubtree: () => {
      s.triggerCrash = true;
    },
    recoverSubtree: () => {
      s.triggerCrash = false;
    },
    submitFeedback: (fd: FormData) => {
      const author = String(fd.get('author') ?? '').trim() || '匿名';
      const tier = String(fd.get('tier') ?? 'core');
      const notes = String(fd.get('notes') ?? '').trim() || '（无备注）';
      const subscribe = fd.get('subscribe') ? '已订阅' : '未订阅';
      s.lastSubmission = `${author} [${tier} · ${subscribe}]：${notes}`;
    },
  }));

// Blueprint demonstrating scoped ephemeral local UI state via .create()
export const NoteDraftBlueprint = model({
  text: '',
}).actions((s) => ({
  setText: (v: string) => {
    s.text = v;
  },
  clear: () => {
    s.text = '';
  },
}));
