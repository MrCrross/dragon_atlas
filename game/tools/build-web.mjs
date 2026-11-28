import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';

// The same local bundle runs from a file in Chrome and from the Android WebView asset origin.
await build({
  absWorkingDir: fileURLToPath(new URL('../', import.meta.url)),
  entryPoints: ['src/app/main.tsx'],
  bundle: true,
  outfile: 'www/app.js',
  format: 'iife',
  platform: 'browser',
  target: 'chrome100',
  minify: true,
  legalComments: 'eof',
  define: {'process.env.NODE_ENV': '"production"'}
});
