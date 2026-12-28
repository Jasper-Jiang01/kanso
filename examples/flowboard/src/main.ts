import {
  Column,
  Row,
  defineTheme,
  mount,
  onCleanup,
  provide,
  setTheme,
  view,
} from '@kanso/core';
import { RouterOutlet, createRouter, route } from '@kanso/router';
import { mountDevtools } from '@kanso/devtools';
import { FlowWorkspace, RouterToken } from './models/workspace';
import { TopFilterToolbar, WorkspaceSidebar } from './views/sidebar';
import { KanbanBoardView } from './views/board';
import { IssueListView } from './views/list';
import { IssueDetailView } from './views/detail';
import { AnalyticsView } from './views/analytics';
import {
  CommandPaletteDialog,
  CreateIssueDialog,
  WorkspaceToastPortal,
} from './views/modals';

// Linear-inspired slate dark & crisp light workspace palette
defineTheme({
  dark: {
    bg: '#0b0d13',
    surface: '#12151e',
    panel: '#171b26',
    subtle: '#1f2433',
    elevated: '#1b2030',
    border: '#262c3d',
    text: '#eef2f6',
    muted: '#8a94a6',
    primary: '#6366f1',
    primaryFg: '#ffffff',
    danger: '#ef4444',
    success: '#10b981',
  },
  light: {
    bg: '#f5f7fb',
    surface: '#ffffff',
    panel: '#f8fafc',
    subtle: '#eef2ff',
    elevated: '#ffffff',
    border: '#e2e8f0',
    text: '#0f172a',
    muted: '#64748b',
    primary: '#4f46e5',
    primaryFg: '#ffffff',
    danger: '#dc2626',
    success: '#059669',
  },
});
setTheme('dark');

const flowRouter = createRouter({
  mode: 'hash',
  initialUrl: '/board',
  routes: [
    route({ path: '/', view: () => KanbanBoardView() }),
    route({ path: '/board', view: () => KanbanBoardView() }),
    route({ path: '/list', view: () => IssueListView() }),
    route({ path: '/analytics', view: () => AnalyticsView() }),
    route({ path: '/issue/:id', view: (ctx) => IssueDetailView(ctx) }),
  ],
  fallback: () => KanbanBoardView(),
});

const FlowBoardApp = view(() => {
  // Zero-<Provider> lexical scope DI: make `flowRouter` injectable anywhere inside the app!
  provide(RouterToken, flowRouter);

  // Global Cmd+K / Ctrl+K shortcut registered once in root setup & auto-disposed via `onCleanup`
  const onGlobalKey = (e: KeyboardEvent) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      FlowWorkspace.cmdOpen ? FlowWorkspace.closeCmd() : FlowWorkspace.openCmd();
    }
  };
  window.addEventListener('keydown', onGlobalKey);
  onCleanup(() => window.removeEventListener('keydown', onGlobalKey));

  return Row(
    { align: 'stretch', gap: 0 },
    WorkspaceSidebar(),
    Column(
      { gap: 0 },
      TopFilterToolbar(),
      RouterOutlet(flowRouter)
    ).grow(),
    CommandPaletteDialog(),
    CreateIssueDialog(),
    WorkspaceToastPortal()
  );
});

const root = document.getElementById('app');
if (root) {
  mount(FlowBoardApp, root);
  mountDevtools({
    models: { FlowWorkspace },
  });
}
