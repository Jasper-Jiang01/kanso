export interface PlaygroundPreset {
  id: string;
  label: string;
  subtitle: string;
  code: string;
}

export const PLAYGROUND_PRESETS: PlaygroundPreset[] = [
  {
    id: 'todo',
    label: '1. Pythonic Todo',
    subtitle: 'Flat model + native getter + When / For / Spacer — zero JSX, zero CSS files',
    code: `import { Badge, Button, Column, For, Input, Row, Spacer, Text, When, model, view } from '@kanso/core';

export const TodoStore = model({
  draft: '',
  items: [
    { id: 1, title: 'Evaporate static trees via Oxc', done: true },
    { id: 2, title: 'Keep core runtime < 3 KB gzip', done: false },
    { id: 3, title: 'Try editing this code live!', done: false },
  ],
  get remaining() {
    return this.items.filter((i) => !i.done).length;
  },
  setDraft(v: string) {
    this.draft = v;
  },
  add() {
    if (!this.draft.trim()) return;
    // Pythonic direct array mutation — zero [...spread] shallow copy needed!
    this.items.unshift({ id: Date.now(), title: this.draft.trim(), done: false });
    this.draft = '';
  },
  toggle(id: number) {
    // Direct nested property mutation triggers O(1) leaf Signal update!
    const hit = this.items.find((i) => i.id === id);
    if (hit) hit.done = !hit.done;
  },
});

export const App = view(TodoStore, (m) =>
  Column(
    { gap: 12 },
    Row(
      Text('Sprint Checklist').heading(2),
      Spacer(),
      Badge(\`\${m.remaining} left\`).primary()
    ).middle(),

    Row(
      { gap: 8 },
      Input().grow().placeholder('Add a task…').value(m.draft).onInput(m.setDraft),
      Button('Add').primary().click(m.add)
    ),

    When(
      m.items.length > 0,
      For(m.items, (item) =>
        Row(
          Text(item.title).bold().click(() => m.toggle(item.id)),
          Spacer(),
          When(item.done, Badge('Done').success(), Badge('Open').muted())
        )
          .panel()
          .pad(10)
          .middle()
      ),
      Text('All tasks done!').muted()
    )
  )
);`,
  },
  {
    id: 'async',
    label: '2. Race-Safe Async',
    subtitle: 'Built-in AbortSignal cancels stale requests automatically — zero useEffect!',
    code: `import { Badge, Button, Column, Input, Match, Row, Spacer, Text, model, view } from '@kanso/core';

const PACKAGES = ['kanso-core', 'kanso-router', 'kanso-ssr', 'kanso-compiler', 'oxc-parser', 'vite-plugin'];

export const SearchStore = model({
  query: 'kanso',
  aborted: 0,
  setQuery(q: string) {
    this.query = q;
  },
  simulateBurst() {
    this.query = 'k';
    setTimeout(() => { this.query = 'ka'; }, 50);
    setTimeout(() => { this.query = 'kanso'; }, 100);
  },
}).resource('results', (s) => s.query, (q, { signal }) =>
  new Promise<string[]>((resolve, reject) => {
    const timer = setTimeout(() => {
      const needle = q.trim().toLowerCase();
      resolve(PACKAGES.filter((p) => p.includes(needle)));
    }, 320);
    signal.addEventListener('abort', () => {
      clearTimeout(timer);
      SearchStore.aborted++;
      reject(new Error('Aborted'));
    }, { once: true });
  })
);

export const App = view(SearchStore, (m) =>
  Column(
    { gap: 12 },
    Row(
      Text('AbortSignal Search').heading(2),
      Spacer(),
      Badge(\`Aborted stale: \${m.aborted}\`).mono()
    ).middle(),

    Row(
      { gap: 8 },
      Input().grow().placeholder('Type fast to cancel stale fetches…').value(m.query).onInput(m.setQuery),
      Button('Burst 3×').danger().click(m.simulateBurst)
    ),

    Match(m.results, {
      loading: () => Badge(\`Fetching "\${m.query}" (320ms)…\`).primary(),
      error: (e) => Text(e.message).danger(),
      ready: (list) =>
        Column(
          { gap: 6 },
          ...list.map((pkg) => Row(Text(pkg).mono().bold(), Spacer(), Badge('v0.4').success()).panel().pad(8).middle())
        ),
    })
  )
);`,
  },
  {
    id: 'ticker',
    label: '3. O(1) Live Ticker',
    subtitle: 'High-frequency cell updates mutate Text.data directly with 0 VDOM tree diffing',
    code: `import { Badge, Button, Column, For, Grid, Row, Spacer, Text, model, onCleanup, view } from '@kanso/core';

export const TickerStore = model({
  running: true,
  ticks: 0,
  stocks: [
    { id: 'KNSO', price: 128.4, delta: 2.4 },
    { id: 'RUST', price: 245.1, delta: 1.8 },
    { id: 'OXC', price: 96.7, delta: -0.6 },
    { id: 'VITE', price: 184.0, delta: 3.1 },
  ],
  step() {
    const idx = this.ticks % this.stocks.length;
    const swing = Number(((Math.random() - 0.45) * 2.5).toFixed(2));
    this.stocks = this.stocks.map((s, i) =>
      i === idx ? { ...s, price: Number((s.price + swing).toFixed(2)), delta: swing } : s
    );
    this.ticks++;
  },
  toggle() {
    this.running = !this.running;
  },
});

export const App = view(TickerStore, (m) => {
  const timer = setInterval(() => {
    if (m.running) m.step();
  }, 180);
  onCleanup(() => clearInterval(timer));

  return Column(
    { gap: 12 },
    Row(
      Text('Surgical O(1) Ticker').heading(2),
      Spacer(),
      Badge(\`Ticks: \${m.ticks}\`).mono(),
      Button(() => (m.running ? 'Pause' : 'Resume')).primary().click(m.toggle)
    ).middle(),

    Grid(
      { cols: 2, gap: 10 },
      For(m.stocks, (item) =>
        Column(
          { gap: 4, pad: 12 },
          Row(
            Text(item.id).bold().mono(),
            Spacer(),
            Badge(() => (item.delta >= 0 ? \`+\${item.delta}\` : \`\${item.delta}\`))
              .tone(() => (item.delta >= 0 ? 'success' : 'danger'))
          ).middle(),
          Text(() => \`$\${item.price.toFixed(2)}\`).font(20).bold().mono().tabular()
        ).panel()
      )
    )
  );
});`,
  },
  {
    id: 'resilience',
    label: '4. Catch & <dialog>',
    subtitle: 'Declarative error boundary recovery + zero-Portal native browser <dialog>',
    code: `import { Badge, Button, Catch, Column, Dialog, Row, Spacer, Text, model, view } from '@kanso/core';

export const SafeStore = model({
  count: 3,
  broken: false,
  modalOpen: false,
  inc() { this.count++; },
  crash() { this.broken = true; },
  heal() { this.broken = false; },
  openModal() { this.modalOpen = true; },
  closeModal() { this.modalOpen = false; },
});

export const App = view(SafeStore, (m) =>
  Column(
    { gap: 12 },
    Row(Text('Resilience & Native Top-Layer').heading(2), Spacer(), Badge(\`count=\${m.count}\`).mono()).middle(),

    Catch(
      () =>
        Row(
          Text(() => {
            if (m.broken) throw new Error('Simulated render crash!');
            return 'Protected widget is healthy.';
          }),
          Spacer(),
          Button('Trigger Crash').danger().click(m.crash)
        ).panel().pad(12).middle(),
      (err, reset) =>
        Row(
          Text(\`Isolated: \${err.message}\`).danger().bold(),
          Spacer(),
          Button('Heal Subtree').primary().click(() => { m.heal(); reset(); })
        ).panel().pad(12).middle()
    ),

    Row(
      { gap: 8 },
      Button('+1 State Survives Crash').click(m.inc),
      Button('Open Native <dialog>').primary().click(m.openModal)
    ),

    Dialog({
      open: m.modalOpen,
      onClose: m.closeModal,
      title: 'Native Modal',
      content: () =>
        Column(
          { gap: 12 },
          Text('Native Browser <dialog>').heading(2),
          Text('Zero Portals, zero z-index wars, automatic Esc & focus restoration.').muted(),
          Button('Close').primary().click(m.closeModal)
        ),
    })
  )
);`,
  },
  {
    id: 'v05-directives',
    label: '5. Canvas & Validate',
    subtitle: 'v0.5 Deep Proxy + .validate() + keyframes() + .use(sparklineDirective) Canvas bridge',
    code: `import { Badge, Box, Button, Column, Input, Row, Spacer, Text, When, keyframes, model, view } from '@kanso/core';
import { sparklineDirective } from '@kanso/ui';

const pulse = keyframes('livePulse', {
  from: { opacity: 0.65, scale: 0.96 },
  to: { opacity: 1, scale: 1 },
});

// 0-arg pure sub-view: fused directly into parent <template> at compile time!
const LiveStatusPill = () =>
  Badge('LIVE CANVAS')
    .pill()
    .primary()
    .font(10)
    .animate(\`\${pulse} 1.4s ease-in-out infinite alternate\`);

export const MetricForm = model({
  label: 'Q4 Throughput',
  nextValue: '46',
  series: [18, 25, 22, 34, 31, 42],
  get latest() {
    return this.series[this.series.length - 1] ?? 0;
  },
  setLabel(v: string) {
    this.label = v;
    MetricForm.touch('label');
  },
  setNextValue(v: string) {
    this.nextValue = v;
    MetricForm.touch('nextValue');
  },
  pushSample() {
    if (!MetricForm.touch()) return;
    // Direct .push() updates Canvas sparkline & derived getter in O(1)!
    this.series.push(Number(this.nextValue));
    this.nextValue = String(Math.round(20 + Math.random() * 35));
  },
}).validate({
  label: (v) => (v.trim().length >= 3 ? null : 'Title must be at least 3 chars'),
  nextValue: (v) =>
    Number(v) >= 1 && Number(v) <= 100 ? null : 'Enter a number between 1 and 100',
});

export const App = view(MetricForm, (m) =>
  Column(
    { gap: 12 },
    Row(
      Text(m.label).heading(2),
      Spacer(),
      LiveStatusPill(),
      Badge(\`Latest: \${m.latest}\`).mono()
    ).middle(),

    Box()
      .as('canvas')
      .fullWidth()
      .height(84)
      .panel()
      .pad(6)
      .use(sparklineDirective, () => ({
        values: [...m.series],
        color: '#6366f1',
        fillOpacity: 0.24,
      })),

    Column(
      { gap: 6 },
      Row(
        { gap: 8 },
        Input().grow().placeholder('Metric title…').value(m.label).onInput(m.setLabel),
        Input().width(90).placeholder('1-100').value(m.nextValue).onInput(m.setNextValue),
        Button('+ Push Point').primary().disabled(() => !m.isValid).click(m.pushSample)
      ),
      When(m.errorOf('label'), Text(() => m.errorOf('label') ?? '').danger().font(12)),
      When(m.errorOf('nextValue'), Text(() => m.errorOf('nextValue') ?? '').danger().font(12))
    )
  )
);`,
  },
];
