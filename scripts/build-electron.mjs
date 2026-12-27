import esbuild from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';

const outDir = path.resolve('dist-electron');
fs.mkdirSync(outDir, { recursive: true });

// Copy sql-wasm.wasm next to dist-electron so Electron packaged & dev modes both find it reliably
const wasmSrc = path.resolve('node_modules/sql.js/dist/sql-wasm.wasm');
if (fs.existsSync(wasmSrc)) {
  fs.copyFileSync(wasmSrc, path.join(outDir, 'sql-wasm.wasm'));
}

const shared = {
  bundle: true,
  platform: 'node',
  target: 'node20',
  format: 'cjs',
  external: ['electron'],
  sourcemap: true,
};

await esbuild.build({
  ...shared,
  entryPoints: ['electron/main.ts'],
  outfile: path.join(outDir, 'main.cjs'),
});

await esbuild.build({
  ...shared,
  entryPoints: ['electron/preload.ts'],
  outfile: path.join(outDir, 'preload.cjs'),
});

console.log('[build-electron] Built main.cjs & preload.cjs successfully.');
