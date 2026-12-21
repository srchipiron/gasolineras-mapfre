import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

// Javi (21/12/2026): en ningún texto se habla de «empresa»; quien paga en
// «Más tréboles» es «un tercero». Vale para la app, el registro de cambios y el README.
const raiz = new URL('..', import.meta.url).pathname;
const ficheros = (dir) => readdirSync(join(raiz, dir)).flatMap((n) => {
  const rel = join(dir, n);
  return statSync(join(raiz, rel)).isDirectory() ? ficheros(rel) : /\.(js|html|webmanifest|json)$/.test(n) ? [rel] : [];
});

test('ningún texto de la app ni del README habla de «empresa»', () => {
  for (const f of [...ficheros('public'), ...ficheros('shared'), 'README.md']) {
    const lineas = readFileSync(join(raiz, f), 'utf8').split('\n');
    lineas.forEach((l, i) => assert.doesNotMatch(l, /empresa/i, `${f}:${i + 1}: ${l.trim()}`));
  }
});
