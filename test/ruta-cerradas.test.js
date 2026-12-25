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
