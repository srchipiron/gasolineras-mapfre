import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cerradasAlFinal } from '../shared/ranking.js';

const g = (id, openAtArrival) => ({ station: { id }, openAtArrival });

test('las cerradas al llegar van al final, sin cambiar el orden de las demás', () => {
  const lista = [g('a', true), g('b', false), g('c', null), g('d', true), g('e', false)];
  assert.deepEqual(cerradasAlFinal(lista).map((r) => r.station.id), ['a', 'c', 'd', 'b', 'e']);
});

test('horario desconocido (null) no cuenta como cerrada', () => {
  assert.deepEqual(cerradasAlFinal([g('x', null), g('y', true)]).map((r) => r.station.id), ['x', 'y']);
});

test('no toca la lista original', () => {
  const lista = [g('b', false), g('a', true)];
  cerradasAlFinal(lista);
  assert.equal(lista[0].station.id, 'b');
});

import { abiertasAlPasar } from '../shared/plan.js';

test('con «Salgo a las…», la lista mira si está abierta a la hora de paso, no ahora', () => {
  // Abre de 7:00 a 22:00 todos los días. Ahora son las 0:08 (cerrada), pero sales a las 10:00.
  const st = (id, alongKm) => ({ station: { id, alongKm, schedule: 'L-D: 07:00-22:00' }, open: false, openAtArrival: false });
  const salida = new Date(2026, 11, 26, 10, 0);
  const passAt = (km) => new Date(salida.getTime() + (km / 100) * 3600000); // 100 km/h
  const [a, b] = abiertasAlPasar([st('a', 50), st('b', 1300)], passAt);
  assert.equal(a.openAtArrival, true, 'a las 10:30 está abierta');
  assert.equal(b.openAtArrival, false, 'a las 23:00 ya ha cerrado');
});

test('sin horario conocido se queda como venía y no toca la lista original', () => {
  const lista = [{ station: { id: 'x', alongKm: 10 }, openAtArrival: null }, { station: { id: 'y', alongKm: 5, schedule: 'L-D: 24H' }, openAtArrival: false }];
  const out = abiertasAlPasar(lista, () => new Date(2026, 11, 26, 3, 0));
  assert.equal(out[0], lista[0]);
  assert.equal(out[1].openAtArrival, true);
  assert.equal(lista[1].openAtArrival, false);
});
