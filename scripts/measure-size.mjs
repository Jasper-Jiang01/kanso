import { build } from 'esbuild';
import { brotliCompressSync, constants, gzipSync } from 'node:zlib';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

async function measure(label, entry) {
  const result = await build({
    entryPoints: [path.join(root, entry)],
    bundle: true,
    minify: true,
    format: 'esm',
    target: 'es2022',
    write: false,
    treeShaking: true,
  });
  const code = result.outputFiles[0].contents;
  const raw = code.byteLength;
  const gzip = gzipSync(code, { level: 9 }).byteLength;
  const brotli = brotliCompressSync(code, {
    params: { [constants.BROTLI_PARAM_QUALITY]: 11 },
  }).byteLength;
  console.log(
    `${label.padEnd(24)} raw: ${String(raw).padStart(6)} B | gzip: ${String(gzip).padStart(5)} B (${(gzip / 1024).toFixed(2)} KB) | br: ${String(brotli).padStart(5)} B (${(brotli / 1024).toFixed(2)} KB)`
  );
  return { raw, gzip, brotli };
}

const runtime = await measure('@kanso/core/runtime', 'packages/core/src/runtime.ts');
await measure('@kanso/core/model', 'packages/core/src/model.ts');
await measure('@kanso/core (full)', 'packages/core/src/index.ts');

if (runtime.gzip > 3072) {
  console.error(`FAIL: @kanso/core/runtime gzip size ${runtime.gzip} B exceeds 3072 B (3 KB) target.`);
  process.exit(1);
}
console.log('PASS: @kanso/core/runtime is under 3 KB gzipped!');
