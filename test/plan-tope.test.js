// El tope de tréboles (100 €/día, 300 €/semana) se reparte entre las paradas del plan de ruta.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planStops } from '../shared/plan.js';

// Ruta de 1000 km, depósito de 50 L a 10 L/100 km: hay que parar dos veces (km 300 y km 650).
// En cada sitio, una adherida (1,50 € y 3 %) y una sin tréboles un poco más barata de surtidor (1,47 €).
const est = (id, km, price, percent) => ({
  station: { id, brand: id, alongKm: km, offRouteKm: 0 },
  price, percent, mapfre: percent > 0, effective: price * (1 - percent / 100), open: true,
});
const lista = [est('M1', 300, 1.5, 3), est('N1', 300, 1.47, 0), est('M2', 650, 1.5, 3), est('N2', 650, 1.47, 0)];
const base = { totalKm: 1000, tankL: 50, consumption: 10, stopPenalty: 0 };

test('sin tope que repartir, las dos paradas son en la adherida (1,455 €/L con tréboles)', () => {
  const p = planStops(lista, base);
  assert.deepEqual(p.stops.map((s) => s.r.station.id), ['M1', 'M2']);
  const q = planStops(lista, { ...base, capLeft: 300 });
  assert.deepEqual(q.stops.map((s) => s.r.station.id), ['M1', 'M2'], 'con tope de sobra, igual');
});

test('si solo quedan 40 € con tréboles hoy, la primera parada los gasta y la segunda va a la más barata', () => {
  const p = planStops(lista, { ...base, capLeft: 40 });
  assert.deepEqual(p.stops.map((s) => s.r.station.id), ['M1', 'N2']);
  // Primera: 30 L × 1,50 = 45 €, de ellos 40 € con el 3 % → 43,80 €.
  assert.ok(Math.abs(p.stops[0].cost - 43.8) < 0.01, `${p.stops[0].cost}`);
  assert.equal(p.stops[0].capped, true);
  assert.ok(Math.abs(p.stops[1].price - 1.47) < 1e-9);
});

test('si la adherida no cabe entera en el tope, su precio por litro sale con los tréboles que caben', () => {
  const solo = [est('M1', 300, 1.5, 3), est('M2', 650, 1.5, 3)];
  const p = planStops(solo, { ...base, capLeft: 50 });
  assert.deepEqual(p.stops.map((s) => s.r.station.id), ['M1', 'M2']);
  // Segunda: 35 L × 1,50 = 52,50 €, solo 5 € con tréboles → 52,35 €.
  assert.ok(Math.abs(p.stops[1].cost - 52.35) < 0.01, `${p.stops[1].cost}`);
  assert.equal(p.stops[1].capped, true);
  assert.ok(Math.abs(p.cost - (43.65 + 52.35)) < 0.01);
});

test('el tope agotado (0 €) deja la ruta como si no hubiera tréboles', () => {
  const p = planStops(lista, { ...base, capLeft: 0 });
  assert.deepEqual(p.stops.map((s) => s.r.station.id), ['N1', 'N2']);
});

test('a veces compensa guardar el tope para la parada grande', () => {
  // Primera parada pequeña obligada en una adherida cara; la segunda, grande, donde los tréboles valen más.
  const l = [est('M1', 300, 1.5, 3), est('N1', 300, 1.47, 0), est('M2', 650, 1.5, 6), est('N2', 650, 1.47, 0)];
  const p = planStops(l, { ...base, capLeft: 50 });
  // M1 gastaría 45 € del tope para ahorrar 1,35 €; guardarlo para M2 (6 %) ahorra 3 € con 50 € → N1 + M2.
  assert.deepEqual(p.stops.map((s) => s.r.station.id), ['N1', 'M2']);
});
