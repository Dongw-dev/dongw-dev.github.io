const esbuild = require('esbuild');
const path = require('path');

esbuild.build({
  entryPoints: [path.join(__dirname, 'src', 'ts', 'main.ts')],
  bundle: true,
  outfile: path.join(__dirname, 'dist', 'game.js'),
  format: 'esm',
  target: 'es2020',
  minify: false,
  sourcemap: true,
  logLevel: 'info',
}).catch(() => process.exit(1));
