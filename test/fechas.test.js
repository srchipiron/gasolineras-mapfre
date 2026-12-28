import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { date, hora } from '../public/js/format.js';

test('fecha y hora en es-ES, y vacío si no valen (sin reventar)', () => {
  assert.match(date('2026-12-26'), /^26 dic\.? 2026$/);
  assert.equal(hora(new Date(2026, 11, 26, 8, 5)), '08:05');
  assert.equal(date('no es fecha'), '');
  assert.equal(date(''), '');
  assert.equal(hora(new Date('x')), '');
  assert.equal(hora(undefined), '');
});

test('el historial de versiones anteriores se pinta al desplegarlo, no al abrir Ajustes', () => {
  const src = readFileSync(new URL('../public/js/views/settings.js', import.meta.url), 'utf8');
  assert.match(src, /<ol start="\$\{NOVEDADES_A_LA_VISTA \+ 1\}"><\/ol>/);
  assert.match(src, /addEventListener\('toggle'/);
});
