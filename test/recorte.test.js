// Cuando hay más gasolineras de las que se mandan, el recorte no puede llevarse las baratas ni el final del viaje
// (pasaba en Madrid con 25 km y en rutas largas: de Barcelona a Sevilla llegaban solo hasta el km 326 de 994).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nearby } from '../shared/cerca.js';
import { alongRoute } from '../server/search.js';

const gasolinera = (id, lat, lon, precio) => ({ id, lat, lon, saleType: 'P', prices: { gasoleoA: precio } });

test('cerca: las 400 más cercanas y, además, las 100 más baratas del resto del radio', () => {
  // 900 gasolineras cada vez más lejos hacia el norte; las tres del final son las más baratas.
  const todas = Array.from({ length: 900 }, (_, i) => gasolinera(String(i), 40 + i * 0.0004, -3.7, i >= 897 ? 1.2 : 1.5 + (i % 50) / 1000));
  const r = nearby(todas, { lat: 40, lon: -3.7, radiusKm: 50, fuel: 'gasoleoA' });
  assert.equal(r.length, 500);
  const ids = new Set(r.map((s) => s.id));
  for (let i = 0; i < 400; i++) assert.ok(ids.has(String(i)), `falta la cercana ${i}`);
  for (const id of ['897', '898', '899']) assert.ok(ids.has(id), `falta la barata ${id}`);
  assert.deepEqual(r.map((s) => s.distanceKm), r.map((s) => s.distanceKm).sort((a, b) => a - b));
  // Donde no se llega al tope no cambia nada.
  assert.equal(nearby(todas.slice(0, 159), { lat: 40, lon: -3.7, radiusKm: 50, fuel: 'gasoleoA' }).length, 159);
});

test('ruta: al recortar quedan gasolineras de todo el viaje y las baratas de cada tramo', () => {
  const ruta = [[37, -3], [45, -3]]; // unos 890 km
  // Muchas al principio y pocas al final, como saliendo de una ciudad grande.
  const todas = [
    ...Array.from({ length: 900 }, (_, i) => gasolinera(`a${i}`, 37 + i * 0.002, -3, 1.5 + (i % 40) / 1000)),
    ...Array.from({ length: 60 }, (_, i) => gasolinera(`b${i}`, 39 + i * 0.1, -3, 1.6)),
    gasolinera('barata', 37.5, -3, 1.2),
  ];
  const r = alongRoute(todas, ruta, { corridorKm: 2, fuel: 'gasoleoA', limit: 600 });
  assert.equal(r.length, 600);
  assert.ok(r.at(-1).alongKm > 870, `llega solo hasta el km ${r.at(-1).alongKm}`);
  assert.equal(r.filter((s) => s.id.startsWith('b') && s.id !== 'barata').length, 60);
  assert.ok(r.some((s) => s.id === 'barata'));
  assert.deepEqual(r.map((s) => s.alongKm), r.map((s) => s.alongKm).sort((a, b) => a - b));
});
