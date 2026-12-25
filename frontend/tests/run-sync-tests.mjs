import { build } from 'esbuild';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

const outfile = resolve('node_modules/.cache/glamsync-sync-test.mjs');
await build({
  entryPoints: ['tests/sync-manager.test.ts'],
  bundle: true,
  platform: 'node',
  format: 'esm',
  outfile,
  packages: 'external',
  define: { 'import.meta.env.VITE_API_BASE_URL': '"/api/v1"' },
});
await import(pathToFileURL(outfile).href);
