import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as esbuild from 'esbuild';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const entryPoint = path.join(rootDir, 'aws', 'contact-lambda.ts');
const outDir = path.join(rootDir, 'dist', 'aws-lambda');

await mkdir(outDir, { recursive: true });

await esbuild.build({
  entryPoints: [entryPoint],
  outdir: outDir,
  bundle: true,
  platform: 'node',
  target: 'node22',
  format: 'cjs',
  minify: true,
  sourcemap: true,
});

console.log(`[build-aws-lambda] Bundled ${path.relative(rootDir, entryPoint)} -> ${path.relative(rootDir, path.join(outDir, 'contact-lambda.js'))}`);
