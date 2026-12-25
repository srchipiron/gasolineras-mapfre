#!/usr/bin/env node
// Cierra la versión de un cambio: pone X.Y.Z en package.json y, si el cambio toca public/, sube VERSION de
// public/sw.js. Después comprueba que shared/changelog.js empieza por esa versión (el texto lo escribe quien
// hace el cambio, en llano: el script no lo inventa).
//
//   node .claude/skills/publicar/scripts/cerrar-version.mjs 1.56.7 [--base origin/desarrollo]
import { readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const args = process.argv.slice(2);
const version = args.find((a) => /^\d+\.\d+\.\d+$/.test(a));
const base = args.includes('--base') ? args[args.indexOf('--base') + 1] : 'origin/desarrollo';
if (!version) {
  console.error('Uso: cerrar-version.mjs X.Y.Z [--base origin/desarrollo]');
  process.exit(2);
}

const pkg = readFileSync('package.json', 'utf8');
const antes = JSON.parse(pkg).version;
writeFileSync('package.json', pkg.replace(/"version":\s*"[^"]+"/, `"version": "${version}"`));
console.log(`package.json: ${antes} → ${version}`);

const cambiados = execFileSync('git', ['diff', '--name-only', base], { encoding: 'utf8' }).split('\n');
const sinConfirmar = execFileSync('git', ['status', '--porcelain'], { encoding: 'utf8' }).split('\n').map((l) => l.slice(3));
const tocaPublic = [...cambiados, ...sinConfirmar].some((f) => f.startsWith('public/') && f !== 'public/sw.js');
const sw = readFileSync('public/sw.js', 'utf8');
const enBase = execFileSync('git', ['show', `${base}:public/sw.js`], { encoding: 'utf8' }).match(/VERSION = 'v(\d+)'/)[1];
const ahora = sw.match(/VERSION = 'v(\d+)'/)[1];
if (tocaPublic && ahora === enBase) {
  writeFileSync('public/sw.js', sw.replace(`VERSION = 'v${ahora}'`, `VERSION = 'v${Number(ahora) + 1}'`));
  console.log(`public/sw.js: v${ahora} → v${Number(ahora) + 1} (el cambio toca public/)`);
} else {
  console.log(`public/sw.js: v${ahora} (${tocaPublic ? 'ya subida' : 'no toca public/'})`);
}

const { CHANGELOG } = await import(new URL(`file://${process.cwd()}/shared/changelog.js?${Date.now()}`));
if (CHANGELOG[0]?.version !== version) {
  console.error(`\nFalta la entrada ${version} arriba del todo en shared/changelog.js (en llano, como las que hay).`);
  process.exit(1);
}
console.log(`shared/changelog.js: empieza por ${version} ✓`);
