import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { scaffoldKansoProject } from '../src/index';

describe('create-kanso Project Scaffolder (spa, widget, ssr)', () => {
  it('scaffolds spa, widget (Web Component), and ssr projects with llms.txt', () => {
    const base = mkdtempSync(join(tmpdir(), 'kanso-cli-'));

    try {
      // 1. SPA template
      const spaDir = join(base, 'my-spa');
      const spa = scaffoldKansoProject({ targetDir: spaDir, template: 'spa' });
      expect(spa.projectName).toBe('my-spa');
      expect(existsSync(join(spaDir, 'llms.txt'))).toBe(true);
      expect(existsSync(join(spaDir, 'README.md'))).toBe(true);
      expect(existsSync(join(spaDir, 'src/models/counter.ts'))).toBe(true);
      expect(existsSync(join(spaDir, 'src/views/app.ts'))).toBe(true);
      const spaModel = readFileSync(join(spaDir, 'src/models/counter.ts'), 'utf8');
      expect(spaModel).toContain('get doubled()');

      // Refuses overwriting non-empty directory without force
      expect(() => scaffoldKansoProject({ targetDir: spaDir, template: 'spa' })).toThrow(
        /not empty/i
      );

      // 2. Embedded < 3KB Web Component Widget template
      const widgetDir = join(base, 'pay');
      const widget = scaffoldKansoProject({ targetDir: widgetDir, template: 'widget' });
      expect(widget.template).toBe('widget');
      const widgetSrc = readFileSync(join(widgetDir, 'src/widget.ts'), 'utf8');
      expect(widgetSrc).toContain("defineElement('kanso-pay'");
      const widgetVite = readFileSync(join(widgetDir, 'vite.config.ts'), 'utf8');
      expect(widgetVite).toContain("entry: 'src/widget.ts'");

      // 3. Edge SSR + Islands template
      const ssrDir = join(base, 'edge-site');
      const ssr = scaffoldKansoProject({ targetDir: ssrDir, template: 'ssr' });
      expect(ssr.template).toBe('ssr');
      expect(existsSync(join(ssrDir, 'src/entry-server.ts'))).toBe(true);
      const clientEntry = readFileSync(join(ssrDir, 'src/entry-client.ts'), 'utf8');
      expect(clientEntry).toContain("strategy: 'interaction'");
    } finally {
      rmSync(base, { recursive: true, force: true });
    }
  });
});
