import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { apuntarIda, leerIda, olvidarIda, aPreguntar, caducada, IDA_KEY, MIN_MS, MAX_MS } from '../public/js/vuelta.js';

const memoria = () => {
  const m = new Map();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), m };
};
const st = { id: '123', brand: 'REPSOL', address: 'Calle Mayor, 3', locality: 'Madrid', lat: 40.4, lon: -3.7, prices: { gasoleoA: 1.459 }, extra: 'no se guarda' };
const T0 = new Date(2026, 11, 21, 10, 0).getTime();
const MIN = 60_000;

test('apunta a qué gasolinera vas, con lo justo para el repostaje', () => {
  const s = memoria();
  apuntarIda(s, st, T0);
  const ida = leerIda(s);
  assert.equal(ida.at, T0);
  assert.equal(ida.station.id, '123');
  assert.deepEqual(ida.station.prices, { gasoleoA: 1.459 });
  assert.equal(ida.station.extra, undefined);
});

test('pregunta solo entre 3 min y 6 h después', () => {
  const s = memoria();
  const ida = apuntarIda(s, st, T0);
  assert.equal(aPreguntar(ida, [], T0 + 1 * MIN), null);
  assert.equal(aPreguntar(ida, [], T0 + MIN_MS)?.id, '123');
  assert.equal(aPreguntar(ida, [], T0 + 2 * 3600_000)?.id, '123');
  assert.equal(aPreguntar(ida, [], T0 + MAX_MS + 1), null);
  assert.equal(caducada(ida, T0 + MAX_MS + 1), true);
  assert.equal(caducada(ida, T0 + 60 * MIN), false);
});

test('no pregunta si ya apuntaste un repostaje en esa gasolinera ese día', () => {
  const ida = apuntarIda(memoria(), st, T0);
  assert.equal(aPreguntar(ida, [{ stationId: '123', date: '2026-12-21' }], T0 + 30 * MIN), null);
  assert.equal(aPreguntar(ida, [{ stationId: '123', date: '2026-12-20' }], T0 + 30 * MIN)?.id, '123');
  assert.equal(aPreguntar(ida, [{ stationId: '999', date: '2026-12-21' }], T0 + 30 * MIN)?.id, '123');
});

test('después de contestar no vuelve a preguntar', () => {
  const s = memoria();
  apuntarIda(s, st, T0);
  olvidarIda(s);
  assert.equal(leerIda(s), null);
  assert.equal(aPreguntar(leerIda(s), [], T0 + 30 * MIN), null);
});

test('datos rotos o sin gasolinera no rompen nada', () => {
  const s = memoria();
  s.setItem(IDA_KEY, '{roto');
  assert.equal(leerIda(s), null);
  assert.equal(apuntarIda(s, null, T0), null);
  assert.equal(leerIda(null), null);
});

test('todos los «Cómo llegar» de una sola gasolinera la apuntan', () => {
  const render = readFileSync(new URL('../public/js/render.js', import.meta.url), 'utf8');
  const enlaces = [...render.matchAll(/<a [^>]*href="(https:\/\/(?:www\.google\.com\/maps\/dir|waze\.com|maps\.apple\.com)[^"]*|\$\{viaje\})"/g)].map((m) => m[0]);
  assert.ok(enlaces.length >= 6, `pocos enlaces: ${enlaces.length}`);
  for (const a of enlaces) assert.match(a, /data-ir="\$\{st\.id\}"/, a);
});
