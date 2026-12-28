#!/usr/bin/env node
import { resolve } from 'node:path';
import { scaffoldKansoProject, type KansoTemplate } from './index.js';

const args = process.argv.slice(2);

if (args.includes('--help') || args.includes('-h')) {
  console.log(`
Usage: create-kanso <project-dir> [--template spa|widget|ssr] [--force]

Templates:
  spa     Multi-route Kanso SPA + @kanso/router + @kanso/devtools (default)
  widget  < 3 KB standalone Web Component SDK embeddable in React/Vue/HTML
  ssr     Zero-dependency Edge SSR + Scoped Islands with in-place hydration
`);
  process.exit(0);
}

let dirArg = 'kanso-app';
let template: KansoTemplate = 'spa';
let force = false;

for (let i = 0; i < args.length; i++) {
  const a = args[i];
  if (a === '--template' || a === '-t') {
    const next = args[++i];
    if (next === 'spa' || next === 'widget' || next === 'ssr') {
      template = next;
    } else {
      console.error(`Unknown template "${next}". Expected: spa | widget | ssr`);
      process.exit(1);
    }
  } else if (a === '--force' || a === '-f') {
    force = true;
  } else if (!a.startsWith('-')) {
    dirArg = a;
  }
}

try {
  const res = scaffoldKansoProject({
    targetDir: resolve(process.cwd(), dirArg),
    template,
    force,
  });

  console.log(`\n✓ Scaffolded Kanso (${res.template}) project in ${res.targetDir}`);
  console.log(`  Includes llms.txt for zero-hallucination AI Agent coding.\n`);
  console.log(`Next steps:`);
  console.log(`  cd ${dirArg}`);
  console.log(`  pnpm install`);
  console.log(`  pnpm dev\n`);
} catch (err) {
  console.error(`Error: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
}
