import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';

export type KansoTemplate = 'spa' | 'widget' | 'ssr';

export interface ScaffoldOptions {
  targetDir: string;
  projectName?: string;
  template?: KansoTemplate;
  force?: boolean;
}

export interface ScaffoldResult {
  targetDir: string;
  projectName: string;
  template: KansoTemplate;
  files: string[];
}

const MINI_LLMS_TXT = `# Kanso Project Guide for AI Agents (llms.txt)
1. Pure TypeScript (.ts) only — NEVER use JSX (.tsx/.jsx) or HTML templates.
2. Static values pass directly: Text('Hello').pad(16). Reactive state reads MUST wrap in an arrow function: Text(() => m.count).
3. Keep business state in detached model({...}) graphs (src/models/*.ts); views (view(Model, (m) => ...)) run strictly once.
4. Inside List / VirtualList, item and index are Signal getters: item().name, idx().
`;

function sanitizePackageName(raw: string): string {
  return (
    raw
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-_]/g, '-')
      .replace(/^-+|-+$/g, '') || 'kanso-app'
  );
}

function toCustomElementTag(pkgName: string): string {
  const clean = pkgName.replace(/[^a-z0-9-]/g, '-').replace(/-+/g, '-');
  return clean.includes('-') ? clean : `kanso-${clean}`;
}

function buildTemplateFiles(name: string, template: KansoTemplate): Record<string, string> {
  const commonTsconfig = JSON.stringify(
    {
      compilerOptions: {
        target: 'ES2022',
        module: 'ESNext',
        moduleResolution: 'Bundler',
        lib: ['ES2022', 'DOM', 'DOM.Iterable'],
        strict: true,
        noEmit: true,
        skipLibCheck: true,
      },
      include: ['src', 'vite.config.ts'],
    },
    null,
    2
  );

  const viteConfig = `import { defineConfig } from 'vite';
import { kansoPlugin } from '@kanso/vite-plugin';

export default defineConfig({
  plugins: [kansoPlugin()],
});
`;

  if (template === 'widget') {
    const tag = toCustomElementTag(name);
    return {
      '.gitignore': 'node_modules/\ndist/\n.DS_Store\n',
      'llms.txt': MINI_LLMS_TXT,
      'tsconfig.json': commonTsconfig,
      'vite.config.ts': `import { defineConfig } from 'vite';
import { kansoPlugin } from '@kanso/vite-plugin';

export default defineConfig({
  plugins: [kansoPlugin()],
  build: {
    lib: {
      entry: 'src/widget.ts',
      name: 'KansoWidget',
      fileName: 'widget',
      formats: ['es'],
    },
  },
});
`,
      'package.json': JSON.stringify(
        {
          name,
          version: '0.1.0',
          private: true,
          type: 'module',
          scripts: {
            dev: 'vite',
            build: 'vite build',
            typecheck: 'tsc --noEmit',
          },
          dependencies: {
            '@kanso/core': '^0.4.0',
          },
          devDependencies: {
            '@kanso/vite-plugin': '^0.4.0',
            typescript: '^5.8.2',
            vite: '^6.2.0',
          },
        },
        null,
        2
      ),
      'index.html': `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <title>${name} — Kanso Embedded Web Component</title>
  </head>
  <body>
    <!-- Drop this custom element into any React, Vue, Angular, or static HTML page -->
    <${tag}></${tag}>
    <script type="module" src="/src/widget.ts"></script>
  </body>
</html>
`,
      'src/widget.ts': `import { Badge, Button, Column, Row, Text, defineElement, model, view } from '@kanso/core';

export const WidgetModel = model({ count: 0 })
  .derived((s) => ({ doubled: () => s.count * 2 }))
  .actions((s) => ({ inc: () => { s.count++; } }));

export const WidgetView = view(WidgetModel, (m) =>
  Column({ gap: 10, pad: 16 })
    .surface('card')
    .maxWidth(320)
    .children(
      Row({ justify: 'between', align: 'center' }).children(
        Text('${name}').bold(),
        Badge('< 3KB Widget').tone('primary')
      ),
      Text(() => \`Count: \${m.count} (×2 = \${m.doubled})\`).mono(),
      Button('Increment').variant('primary').onPress(m.inc)
    )
);

defineElement('${tag}', WidgetView);
`,
    };
  }

  if (template === 'ssr') {
    return {
      '.gitignore': 'node_modules/\ndist/\n.DS_Store\n',
      'llms.txt': MINI_LLMS_TXT,
      'tsconfig.json': commonTsconfig,
      'vite.config.ts': viteConfig,
      'package.json': JSON.stringify(
        {
          name,
          version: '0.1.0',
          private: true,
          type: 'module',
          scripts: {
            dev: 'vite',
            build: 'vite build',
            typecheck: 'tsc --noEmit',
          },
          dependencies: {
            '@kanso/core': '^0.4.0',
            '@kanso/ssr': '^0.4.0',
          },
          devDependencies: {
            '@kanso/vite-plugin': '^0.4.0',
            typescript: '^5.8.2',
            vite: '^6.2.0',
          },
        },
        null,
        2
      ),
      'index.html': `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <title>${name} — Kanso Edge SSR + Islands</title>
  </head>
  <body>
    <div id="app"></div>
    <script type="module" src="/src/entry-client.ts"></script>
  </body>
</html>
`,
      'src/shared.ts': `import { Badge, Button, Column, Row, Text, model } from '@kanso/core';
import { Island } from '@kanso/ssr';

export const CounterModel = model({ hits: 1 }).actions((s) => ({
  inc: () => { s.hits++; },
}));

export const CounterIsland = () =>
  Row({ gap: 8, align: 'center' }).children(
    Badge(() => \`Island Hits: \${CounterModel.hits}\`).mono(),
    Button('+1 (In-Place Hydrated)').variant('primary').onPress(CounterModel.inc)
  );

export const PageView = () =>
  Column({ gap: 14, pad: 24 }).maxWidth(680).center().children(
    Text('${name} — Zero-Hydration Static Hero').heading(1),
    Text('Static subtrees ship 0 client JS; interactive islands hydrate in place on first interaction.').tone('muted'),
    Island('counter', CounterIsland)
  );
`,
      'src/entry-server.ts': `import { renderSSR } from '@kanso/ssr';
import { CounterModel, PageView } from './shared';

export function renderRequest() {
  return renderSSR(PageView, { models: { counter: CounterModel } });
}
`,
      'src/entry-client.ts': `import { hydrateIslands, hydrateModels } from '@kanso/ssr';
import { CounterIsland, CounterModel } from './shared';

hydrateModels({ counter: CounterModel });
hydrateIslands({ counter: CounterIsland }, { strategy: 'interaction' });
`,
    };
  }

  // Default: 'spa'
  return {
    '.gitignore': 'node_modules/\ndist/\n.DS_Store\n',
    'llms.txt': MINI_LLMS_TXT,
    'tsconfig.json': commonTsconfig,
    'vite.config.ts': viteConfig,
    'package.json': JSON.stringify(
      {
        name,
        version: '0.1.0',
        private: true,
        type: 'module',
        scripts: {
          dev: 'vite',
          build: 'vite build',
          typecheck: 'tsc --noEmit',
        },
        dependencies: {
          '@kanso/core': '^0.4.0',
          '@kanso/devtools': '^0.4.0',
          '@kanso/router': '^0.4.0',
        },
        devDependencies: {
          '@kanso/vite-plugin': '^0.4.0',
          typescript: '^5.8.2',
          vite: '^6.2.0',
        },
      },
      null,
      2
    ),
    'index.html': `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${name} — Kanso App</title>
  </head>
  <body>
    <div id="app"></div>
    <script type="module" src="/src/main.ts"></script>
  </body>
</html>
`,
    'src/models/counter.ts': `import { model } from '@kanso/core';

export const CounterModel = model({ count: 0 })
  .derived((s) => ({ doubled: () => s.count * 2 }))
  .actions((s) => ({
    inc: () => { s.count++; },
    reset: () => { s.count = 0; },
  }));
`,
    'src/views/app.ts': `import { Badge, Button, Column, Divider, Row, Text, toggleTheme, view } from '@kanso/core';
import { Link, RouterOutlet, createRouter, route } from '@kanso/router';
import { CounterModel } from '../models/counter';

const HomePage = view(CounterModel, (m) =>
  Column({ gap: 12, pad: 20 }).surface('card').children(
    Text('Welcome to Kanso').heading(2),
    Row({ gap: 8, align: 'center' }).children(
      Text(() => \`Count: \${m.count}\`).bold().mono(),
      Badge(() => \`×2 = \${m.doubled}\`).tone('primary')
    ),
    Row({ gap: 8 }).children(
      Button('+1').variant('primary').onPress(m.inc),
      Button('Reset').variant('ghost').onPress(m.reset)
    )
  )
);

const AboutPage = view(() =>
  Column({ gap: 8, pad: 20 }).surface('card').children(
    Text('Zero JSX · Detached State Graph · < 3KB Runtime').heading(2),
    Text('Edit src/views/app.ts to experience 100% state-preserving HMR.').tone('muted')
  )
);

const router = createRouter({
  mode: 'hash',
  routes: [
    route({ path: '/', view: () => HomePage() }),
    route({ path: '/about', view: () => AboutPage() }),
  ],
});

export const AppView = view(() =>
  Column({ gap: 16, pad: 24 }).maxWidth(760).center().children(
    Row({ justify: 'between', align: 'center' }).children(
      Text('${name}').heading(1),
      Row({ gap: 8 }).children(
        Link(router, '/', 'Home'),
        Link(router, '/about', 'About'),
        Button('Theme').onPress(() => { toggleTheme(); })
      )
    ),
    Divider(),
    RouterOutlet(router)
  )
);
`,
    'src/main.ts': `import { mount } from '@kanso/core';
import { mountDevtools } from '@kanso/devtools';
import { CounterModel } from './models/counter';
import { AppView } from './views/app';

const root = document.getElementById('app');
if (root) {
  mount(AppView, root);
  mountDevtools({ models: { counter: CounterModel } });
}
`,
  };
}

export function scaffoldKansoProject(options: ScaffoldOptions): ScaffoldResult {
  const absDir = resolve(options.targetDir);
  const template: KansoTemplate = options.template ?? 'spa';
  const projectName = sanitizePackageName(options.projectName ?? basename(absDir));

  if (existsSync(absDir) && !options.force) {
    const existing = readdirSync(absDir);
    if (existing.length > 0) {
      throw new Error(`Target directory "${absDir}" is not empty. Pass --force to overwrite.`);
    }
  }

  mkdirSync(absDir, { recursive: true });
  const fileMap = buildTemplateFiles(projectName, template);
  const written: string[] = [];

  for (const [relPath, content] of Object.entries(fileMap)) {
    const fullPath = join(absDir, relPath);
    mkdirSync(dirname(fullPath), { recursive: true });
    writeFileSync(fullPath, content, 'utf8');
    written.push(relPath);
  }

  return {
    targetDir: absDir,
    projectName,
    template,
    files: written,
  };
}
