import { test } from 'node:test';
import assert from 'node:assert/strict';
import { enrich, recommend, ARRIVAL_SPEED_KMH, ROAD_FACTOR } from '../shared/ranking.js';
import { DEFAULT_PROGRAM } from '../shared/treboles.js';

// Miércoles 9/12/2026 a las 21:50 (hora local de quien llama a isOpenAt).
const AHORA = new Date(2026, 11, 9, 21, 50);
const est = (id, brand, price, distanceKm, schedule, extra = {}) => ({ id, brand, prices: { gasoleoA: price }, distanceKm, schedule, lat: 36.8, lon: -2.4, ...extra });
const lista = (stations, now = AHORA) => enrich(stations, { fuel: 'gasoleoA', program: DEFAULT_PROGRAM, litres: 40, consumption: 6.5, now });

test('cada gasolinera sabe a qué hora llegarías y si seguirá abierta entonces', () => {
  // A 15 km en línea recta: 15 × 1,3 = 19,5 km por carretera, a 50 km/h son 23 min: llegas a las 22:13.
  const [lejos, cerca, noSe] = lista([est('1', 'LEJOS', 1.5, 15, 'L-D: 07:00-22:00'), est('2', 'CERCA', 1.52, 1, 'L-D: 07:00-22:00'), est('3', 'SINHORARIO', 1.51, 5, '')]);
  assert.equal(lejos.etaMin, Math.round(15 * ROAD_FACTOR / ARRIVAL_SPEED_KMH * 60));
  assert.equal(lejos.etaMin, 23);
  assert.equal(lejos.open, true, 'ahora está abierta…');
  assert.equal(lejos.openAtArrival, false, '…pero estará cerrada cuando llegues');
  assert.equal(cerca.openAtArrival, true, 'a 1 km llegas a las 21:52');
  assert.equal(noSe.openAtArrival, null, 'sin horario no se sabe: no se descarta');
});

test('en la ruta, la hora de llegada cuenta también los km hasta el desvío', () => {
  const [r] = lista([est('1', 'RUTA', 1.5, undefined, 'L-D: 07:00-22:00', { alongKm: 40, offRouteKm: 1 })]);
  assert.equal(r.etaMin, Math.round((40 + 1 * ROAD_FACTOR) / ARRIVAL_SPEED_KMH * 60)); // 50 min: llegas a las 22:40
  assert.equal(r.openAtArrival, false);
});

test('la recomendación se salta la que cierra antes de que llegues, y lo dice', () => {
  const l = lista([est('1', 'BARATA_LEJOS', 1.2, 15, 'L-D: 07:00-22:00'), est('2', 'CERCA', 1.5, 1, 'L-D: 07:00-23:00'), est('3', 'OTRA', 1.52, 3, 'L-D: 24H')]);
  const rec = recommend(l);
  assert.equal(rec.best.station.brand, 'CERCA', 'la barata cierra a las 22:00 y llegarías a las 22:13');
  assert.equal(rec.cierraAntes.station.brand, 'BARATA_LEJOS', 'se avisa de la que habría ganado');
  assert.ok(rec.cierraAntes.totalCost < rec.best.totalCost);
  assert.equal(rec.nearest.station.brand, 'CERCA');
});

test('si llegas a tiempo, nada cambia: gana la más barata y no hay aviso', () => {
  const l = lista([est('1', 'BARATA_LEJOS', 1.2, 15, 'L-D: 07:00-23:30'), est('2', 'CERCA', 1.5, 1, 'L-D: 07:00-23:30')]);
  const rec = recommend(l);
  assert.equal(rec.best.station.brand, 'BARATA_LEJOS');
  assert.equal(rec.cierraAntes, null);
});

test('si todas cerrarán antes de que llegues, se vuelve a las abiertas ahora (mejor eso que nada)', () => {
  const l = lista([est('1', 'A', 1.45, 40, 'L-D: 07:00-22:00'), est('2', 'B', 1.5, 45, 'L-D: 07:00-22:00')]);
  const rec = recommend(l);
  assert.ok(rec, 'sigue aconsejando algo');
  assert.equal(rec.best.station.brand, 'A');
  assert.equal(rec.cierraAntes, null, 'no hay una abierta a la llegada con la que compararla');
  // y las cerradas ahora siguen sin aconsejarse
  assert.equal(recommend(lista([est('1', 'A', 1.45, 1, 'L-D: 07:00-21:00')])), null);
});

test('el modo «Más tréboles» también se salta la que cierra antes de llegar', () => {
  const l = lista([est('1', 'LEJOS', 1.45, 15, 'L-D: 07:00-22:00'), est('2', 'CERCA', 1.5, 1, 'L-D: 24H')]);
  assert.equal(recommend(l, { company: true }).best.station.brand, 'CERCA');
});
