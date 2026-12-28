import {
  Badge,
  Box,
  Button,
  Column,
  Divider,
  For,
  Grid,
  Row,
  Spacer,
  Text,
  Textarea,
  When,
  getTheme,
  model,
  toggleTheme,
  view,
} from '@kanso/core';
import type { DevtoolsController } from '@kanso/devtools';
import { PLAYGROUND_PRESETS } from './presets';
import { compileAndMountSandbox } from './runner';

let activeCleanup: (() => void) | null = null;
let activeDevtools: DevtoolsController | null = null;
let stageElement: HTMLElement | null = null;
let debounceTimer: ReturnType<typeof setTimeout> | null = null;

export const PlaygroundStore = model({
  activePresetId: PLAYGROUND_PRESETS[0].id,
  subtitle: PLAYGROUND_PRESETS[0].subtitle,
  source: PLAYGROUND_PRESETS[0].code,
  outputTab: 'js' as 'js' | 'css',
  minifyCss: false,
  compiledJs: '',
  compiledCss: '',
  templatesExtracted: 0,
  staticNodesEvaporated: 0,
  dynamicSlotsBound: 0,
  atomicRulesGenerated: 0,
  compileMs: 0,
  errorMsg: '',
  warningMsg: '',
  snapshotCount: 0,
  snapshots: [] as Array<{ id: number; label: string; timestamp: string }>,

  selectPreset(id: string) {
    const found = PLAYGROUND_PRESETS.find((p) => p.id === id);
    if (!found) return;
    this.activePresetId = found.id;
    this.subtitle = found.subtitle;
    this.source = found.code;
    runNow();
  },

  updateSource(next: string) {
    this.source = next;
    if (debounceTimer) clearTimeout(debounceTimer);
    debounceTimer = setTimeout(runNow, 90);
  },

  setOutputTab(tab: 'js' | 'css') {
    this.outputTab = tab;
  },

  toggleMinifyCss() {
    this.minifyCss = !this.minifyCss;
    runNow();
  },

  recordSnapshot() {
    if (!activeDevtools) return;
    activeDevtools.takeSnapshot();
    const list = activeDevtools.snapshots();
    this.snapshots = list.map((s) => ({ id: s.id, label: s.label, timestamp: s.timestamp }));
    this.snapshotCount = list.length;
  },

  restoreSnapshot(id: number) {
    activeDevtools?.restoreSnapshot(id);
  },
});

function runNow(): void {
  if (!stageElement) return;
  activeCleanup?.();
  activeCleanup = null;
  activeDevtools = null;

  const out = compileAndMountSandbox(PlaygroundStore.source, stageElement, {
    minifyCss: PlaygroundStore.minifyCss,
  });
  activeCleanup = out.dispose;
  activeDevtools = out.devtools;

  PlaygroundStore.compiledJs = out.compiledJs;
  PlaygroundStore.compiledCss = out.compiledCss || '/* No static atomic rules needed */';
  PlaygroundStore.templatesExtracted = out.stats.templatesExtracted;
  PlaygroundStore.staticNodesEvaporated = out.stats.staticNodesEvaporated;
  PlaygroundStore.dynamicSlotsBound = out.stats.dynamicSlotsBound;
  PlaygroundStore.atomicRulesGenerated = out.stats.atomicRulesGenerated;
  PlaygroundStore.compileMs = out.compileMs;
  PlaygroundStore.errorMsg = out.error ?? '';
  PlaygroundStore.warningMsg = out.warnings.map((w) => `Line ${w.line}: ${w.message}`).join('\n');
  PlaygroundStore.snapshots = [];
  PlaygroundStore.snapshotCount = 0;
}

export const PlaygroundApp = view(PlaygroundStore, (m) =>
  Column(
    { gap: 16, pad: 20 },
    // Top Header Bar
    Row(
      { gap: 12, wrap: true },
      Row(
        { gap: 10 },
        Badge('Kanso v0.5').primary(),
        Text('Live AOT Compiler Playground').heading(1).font(22),
        Badge('2.99 KB Runtime').mono()
      ).middle(),
      Spacer(),
      Row(
        { gap: 8, wrap: true },
        ...PLAYGROUND_PRESETS.map((p) =>
          Button(p.label)
            .variant(m.activePresetId === p.id ? 'primary' : 'secondary')
            .click(() => m.selectPreset(p.id))
        ),
        Button(() => (getTheme() === 'dark' ? 'Light' : 'Dark')).ghost().click(() => {
          toggleTheme();
        }),
        Button('GitHub ★')
          .as('a')
          .click(() => {
            window.open('https://github.com/Jasper-Jiang01/kanso', '_blank', 'noopener');
          })
      ).middle()
    ).between(),

    Text(m.subtitle).muted().font(13),
    Divider(),

    // 3-Pane Live Workbench
    Grid(
      { cols: 1, gap: 16 },
      // Pane 1: Editable Pure TypeScript Source
      Column(
        { gap: 10, pad: 16 },
        Row(
          Text('1. Pure TypeScript (.ts)').heading(2),
          Spacer(),
          Badge(() => `AOT: ${m.compileMs} ms`).mono().success()
        ).middle(),
        Textarea()
          .rows(24)
          .mono()
          .font(12)
          .value(m.source)
          .onInput((v) => m.updateSource(v))
          .onKeyDown((e) => {
            if (e.key === 'Tab') {
              e.preventDefault();
              const el = e.currentTarget as HTMLTextAreaElement;
              const start = el.selectionStart;
              const end = el.selectionEnd;
              const next = `${el.value.slice(0, start)}  ${el.value.slice(end)}`;
              el.value = next;
              el.selectionStart = el.selectionEnd = start + 2;
              m.updateSource(next);
            }
          })
          .css({ minHeight: 460, lineHeight: 1.55 }),
        When(
          m.errorMsg !== '',
          Text(() => `Compile / Runtime Error: ${m.errorMsg}`).danger().mono().font(12)
        ),
        When(
          m.warningMsg !== '',
          Text(() => m.warningMsg).tone('primary').mono().font(12)
        )
      ).card(),

      // Pane 2: Live Interactive Preview + Time-Travel Snapshots
      Column(
        { gap: 12, pad: 16 },
        Row(
          Text('2. Live Compiled Preview').heading(2),
          Spacer(),
          Badge('0 VDOM · Real DOM').mono()
        ).middle(),
        Box()
          .panel()
          .pad(16)
          .css({ minHeight: 330 })
          .ref((el) => {
            stageElement = el as HTMLElement;
            queueMicrotask(runNow);
          }),
        Divider(),
        Row(
          Text('Time-Travel State Snapshots').bold().font(13),
          Spacer(),
          Button('+ Record Snapshot').primary().click(m.recordSnapshot)
        ).middle(),
        When(
          m.snapshotCount > 0,
          Column(
            { gap: 6 },
            For(m.snapshots, (snap) =>
              Row(
                Text(() => `${snap.label} (${snap.timestamp})`).mono().font(12),
                Spacer(),
                Button('Restore').ghost().click(() => m.restoreSnapshot(snap.id))
              )
                .panel()
                .padX(10)
                .padY(6)
                .middle()
            )
          ),
          Text('Interact with the preview above, record a snapshot, mutate state, and restore in 1 click!')
            .muted()
            .font(12)
        )
      ).card(),

      // Pane 3: Evaporated Output (_tpl + _walk + Atomic CSS)
      Column(
        { gap: 12, pad: 16 },
        Row(
          Text('3. Evaporated AOT Output').heading(2),
          Spacer(),
          Row(
            { gap: 6 },
            Button('JS (_tpl)').variant(m.outputTab === 'js' ? 'primary' : 'secondary').click(() => m.setOutputTab('js')),
            Button('Atomic CSS').variant(m.outputTab === 'css' ? 'primary' : 'secondary').click(() => m.setOutputTab('css')),
            Button(() => (m.minifyCss ? 'Hash: _k0 ✓' : 'Hash: _k0'))
              .variant(m.minifyCss ? 'primary' : 'ghost')
              .click(m.toggleMinifyCss)
          )
        ).middle(),

        Grid(
          { cols: 4, gap: 8 },
          Column({ gap: 2, pad: 8 }, Text('<template>').muted().font(11), Text(m.templatesExtracted).bold().mono().font(18).primary()).panel(),
          Column({ gap: 2, pad: 8 }, Text('Evaporated').muted().font(11), Text(m.staticNodesEvaporated).bold().mono().font(18).success()).panel(),
          Column({ gap: 2, pad: 8 }, Text('O(1) Slots').muted().font(11), Text(m.dynamicSlotsBound).bold().mono().font(18)).panel(),
          Column({ gap: 2, pad: 8 }, Text('CSS Rules').muted().font(11), Text(m.atomicRulesGenerated).bold().mono().font(18)).panel()
        ),

        Box()
          .as('pre')
          .panel()
          .pad(12)
          .mono()
          .font(11)
          .scrollY()
          .css({ margin: 0, maxHeight: 330, whiteSpace: 'pre-wrap', wordBreak: 'break-word', lineHeight: 1.5 })
          .children(
            Text(() => (m.outputTab === 'js' ? m.compiledJs : m.compiledCss))
          ),

        Column(
          { gap: 6, pad: 10 },
          Row(Text('Core Runtime Gzip Comparison').bold().font(12), Spacer(), Badge('14× Smaller').success()).middle(),
          Row({ gap: 8 }, Text('Kanso').mono().font(11).width(54), Box().bg('var(--k-primary)').height(10).radius(99).width('7%'), Text('2.99 KB').mono().font(11).primary()).middle(),
          Row({ gap: 8 }, Text('React').mono().font(11).width(54), Box().bg('var(--k-muted)').height(10).radius(99).width('78%'), Text('~42.0 KB').mono().font(11).muted()).middle()
        ).panel()
      ).card()
    ).lg({ cols: 3, gap: 16 })
  )
    .maxWidth(1480)
    .center()
);
