// Bundles src/ into www/ (the folder Capacitor packages into the Android app).
import { build } from 'esbuild';
import { cpSync, mkdirSync, rmSync, existsSync } from 'node:fs';

const out = 'www';
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });

const common = { bundle: true, minify: true, sourcemap: false, target: ['chrome80'], legalComments: 'none', logLevel: 'warning' };
await build({ ...common, entryPoints: ['src/js/app.js'], outfile: `${out}/app.js`, format: 'iife' });
await build({ ...common, entryPoints: ['src/js/hint.worker.js'], outfile: `${out}/hint.worker.js`, format: 'iife' });
await build({ entryPoints: ['src/css/style.css'], outfile: `${out}/style.css`, minify: true, bundle: true, logLevel: 'warning' });
cpSync('src/index.html', `${out}/index.html`);
if (existsSync('src/public')) cpSync('src/public', out, { recursive: true });
console.log('Built www/');
