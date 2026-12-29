// «Gasto del viaje» en Ruta: con plan de paradas cogía la mejor de Club MAPFRE aunque otra saliera más barata (visto
// el 29/12: PETROMAX a 1,357 € con tréboles y, debajo, PLENERGY a 1,305 €).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { paraElViaje } from '../shared/ranking.js';

const g = (id, effective, extra) => ({ station: { id }, effective, mapfre: false, openAtArrival: true, ...extra });
const lista = [g('mapfre', 1.357, { mapfre: true }), g('barata', 1.305), g('cerrada', 1.2, { openAtArrival: false })];

test('en «Mejor precio», la más barata con los tréboles descontados que esté abierta al pasar', () => {
  assert.equal(paraElViaje(lista).station.id, 'barata');
});

test('en «Más tréboles», la mejor de Club MAPFRE', () => {
  assert.equal(paraElViaje(lista, { company: true }).station.id, 'mapfre');
});

test('si todas estarán cerradas, la mejor de todas; sin gasolineras, ninguna', () => {
  assert.equal(paraElViaje([g('x', 1.5, { openAtArrival: false })]).station.id, 'x');
  assert.equal(paraElViaje([]), null);
});
