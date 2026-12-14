import { test } from 'node:test';
import assert from 'node:assert/strict';
import { vistaInicial, VISTA_KEY } from '../public/js/vista-mapa.js';

const guardado = (v) => ({ getItem: (k) => (k === VISTA_KEY ? v : null) });

test('el mapa empieza donde se quedó; la primera vez, toda España', () => {
  assert.deepEqual(vistaInicial(guardado(JSON.stringify({ lat: 40.41, lon: -3.7, zoom: 12 }))), [[40.41, -3.7], 12]);
  assert.deepEqual(vistaInicial(guardado(null)), [[40.2, -3.7], 6]);
  assert.deepEqual(vistaInicial(null), [[40.2, -3.7], 6]);
});

test('un guardado roto o absurdo no rompe el mapa', () => {
  assert.deepEqual(vistaInicial(guardado('{no es json')), [[40.2, -3.7], 6]);
  assert.deepEqual(vistaInicial(guardado(JSON.stringify({ lat: 200, lon: 0, zoom: 10 }))), [[40.2, -3.7], 6]);
  assert.deepEqual(vistaInicial(guardado(JSON.stringify({ lat: 40, lon: -3, zoom: 40 }))), [[40.2, -3.7], 6]);
  assert.deepEqual(vistaInicial({ getItem() { throw new Error('privado'); } }), [[40.2, -3.7], 6]);
});
