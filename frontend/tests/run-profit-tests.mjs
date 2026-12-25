import { build } from 'esbuild';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
const outfile = resolve('node_modules/.cache/glamsync-profit-test.mjs');
await build({entryPoints:['tests/profit-analysis.test.ts'],bundle:true,platform:'node',format:'esm',outfile,packages:'external'});
await import(pathToFileURL(outfile).href);
