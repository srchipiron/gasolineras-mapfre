// «Cerca», en el orden por defecto («Lo mejor para ti» y «Más tréboles»): las que estarán cerradas al llegar van al
// final, como en «Ruta» y como «Te aconsejo». Visto el 28/12 a las 5:30: las dos primeras de la lista estaban cerradas.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ordenarLista } from '../shared/ranking.js';

const g = (id, extra) => ({ station: { id, distanceKm: 1 }, openAtArrival: true, trebolShare: 0.03, pumpCost: 50, totalCost: 50, price: 1.4, effective: 1.4, ...extra });
const ids = (l) => l.map((r) => r.station.id);

test('orden por defecto: las cerradas al llegar, al final', () => {
  const lista = [g('cerrada', { openAtArrival: false, totalCost: 40, pumpCost: 40 }), g('abierta'), g('sinHorario', { openAtArrival: null, totalCost: 60, pumpCost: 60 })];
  assert.deepEqual(ids(ordenarLista(lista, 'total')), ['abierta', 'sinHorario', 'cerrada']);
  assert.deepEqual(ids(ordenarLista(lista, 'treboles')), ['abierta', 'sinHorario', 'cerrada']);
});

test('si eliges ordenar por precio o distancia, no se mueve ninguna', () => {
  const lista = [g('abierta', { station: { id: 'abierta', distanceKm: 2 } }), g('cerrada', { openAtArrival: false, price: 1.2, effective: 1.2 })];
  for (const orden of ['price', 'effective', 'distance']) assert.deepEqual(ids(ordenarLista(lista, orden)), ['cerrada', 'abierta'], orden);
});
