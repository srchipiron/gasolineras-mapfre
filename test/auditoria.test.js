// Arreglos de la auditoría del 22/12/2026 (cada uno con el caso que fallaba).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openStatus, isOpenAt, is24h } from '../shared/horario.js';
import { capStatus, DEFAULT_PROGRAM } from '../shared/treboles.js';

const lunes10 = new Date(2026, 11, 21, 10, 0);

test('horario: «hasta las 23:59» es hasta medianoche (no cierra un minuto)', () => {
  assert.equal(is24h('L-D: 00:00-23:59'), true);
  assert.equal(isOpenAt('L-D: 07:00-23:59', new Date(2026, 11, 21, 23, 59)), true);
  assert.equal(openStatus('L-D: 07:00-23:59', new Date(2026, 11, 21, 22, 0)).label, 'Abierta · cierra a medianoche');
});

test('horario: abierta 24 h varios días seguidos dice cuándo cierra de verdad', () => {
  assert.equal(openStatus('L-V: 24H; S: 08:00-14:00', lunes10).label, 'Abierta · cierra el viernes a medianoche');
  assert.equal(openStatus('L-D: 22:00-06:00', new Date(2026, 11, 21, 23, 0)).label, 'Abierta · cierra mañana a las 06:00');
  assert.equal(openStatus('L-D: 06:00-22:00', lunes10).label, 'Abierta · cierra a las 22:00');
});

test('horario: si solo abre los domingos y ya cerró, abre el domingo que viene', () => {
  assert.equal(openStatus('D: 08:00-14:00', new Date(2026, 11, 27, 15, 0)).label, 'Cerrada · abre el domingo que viene a las 08:00');
});

test('tope: un repostaje de GLP (0 % de tréboles) no gasta los 100 €', () => {
  const glp = { mapfre: true, fuel: 'glp', amount: 80, eligibleAmount: 80, percent: 0, treboles: 0, date: '2026-12-21' };
  assert.equal(capStatus('2026-12-21', [glp], DEFAULT_PROGRAM).day.left, 100);
  const diesel = { ...glp, fuel: 'gasoleoA', percent: 3 };
  assert.equal(capStatus('2026-12-21', [diesel], DEFAULT_PROGRAM).day.left, 20);
  const antiguo = { mapfre: true, amount: 30, date: '2026-12-21' }; // sin % guardado: cuenta, como antes
  assert.equal(capStatus('2026-12-21', [antiguo], DEFAULT_PROGRAM).day.left, 70);
});

test('tope: importes guardados como texto (copias viejas) se suman como números', () => {
  const log = [
    { mapfre: true, eligibleAmount: '50', percent: 3, date: '2026-12-21' },
    { mapfre: true, eligibleAmount: '30', percent: 3, date: '2026-12-21' },
  ];
  assert.equal(capStatus('2026-12-21', log, DEFAULT_PROGRAM).day.used, 80);
});

// ---- Carburantes (Javi, 22/12): diésel y «gasolina» = la 95 o la 98, la más barata de cada gasolinera ----
import { carburantesParaElegir, carburantesParaApuntar, PRINCIPALES, A_PRINCIPAL, FUEL_BY_KEY, claveDePrecio, precioDe, gradoDe, fuelLabel } from '../shared/fuels.js';
import { nearby } from '../shared/cerca.js';
import { enrich } from '../shared/ranking.js';

test('carburantes: en la lista solo diésel y gasolina', () => {
  assert.deepEqual(carburantesParaElegir().map((f) => f.label), ['Diésel', 'Gasolina']);
  assert.deepEqual(carburantesParaElegir('gasolina').map((f) => f.key), PRINCIPALES);
  assert.equal(fuelLabel('gasolina'), 'Gasolina');
});

test('carburantes: si tu vehículo usa otro (GLP), también sale para no perderlo', () => {
  assert.deepEqual(carburantesParaElegir('glp').map((f) => f.key), ['gasoleoA', 'gasolina', 'glp']);
});

test('carburantes: al apuntar un repostaje se dice si fue 95 o 98', () => {
  assert.deepEqual(carburantesParaApuntar('g98e5').map((f) => f.key), ['gasoleoA', 'g95e5', 'g98e5']);
});

test('carburantes: la 95 y la 98 (y las parecidas) pasan a «gasolina»; el GLP se respeta', () => {
  assert.equal(A_PRINCIPAL.g98e10, 'gasolina');
  assert.equal(A_PRINCIPAL.g95e5, 'gasolina');
  for (const [de, a] of Object.entries(A_PRINCIPAL)) {
    assert.ok(FUEL_BY_KEY[de], de);
    assert.ok(PRINCIPALES.includes(a), a);
  }
  assert.equal(A_PRINCIPAL.glp, undefined);
});

test('gasolina: la más barata de la 95 y la 98; si solo hay una, esa; a igual precio, la 98', () => {
  assert.equal(claveDePrecio({ g95e5: 1.5, g98e5: 1.6 }, 'gasolina'), 'g95e5');
  assert.equal(claveDePrecio({ g95e5: 1.5, g98e5: 1.45 }, 'gasolina'), 'g98e5');
  assert.equal(claveDePrecio({ g98e5: 1.6 }, 'gasolina'), 'g98e5');
  assert.equal(claveDePrecio({ g95e5: 1.5, g98e5: 1.5 }, 'gasolina'), 'g98e5');
  assert.equal(precioDe({ gasoleoA: 1.4 }, 'gasolina'), undefined);
  assert.equal(precioDe({ gasoleoA: 1.4 }, 'gasoleoA'), 1.4);
  assert.equal(gradoDe({ g95e5: 1.5, g98e5: 1.6 }, 'gasolina'), '95');
  assert.equal(gradoDe({ g95e5: 1.5 }, 'gasoleoA'), '');
});

test('gasolina: no se pierde la gasolinera que solo tiene 98 (ni la que solo tiene 95)', () => {
  const st = (id, prices) => ({ id, lat: 40.4, lon: -3.7, prices });
  const lista = [st('a', { g95e5: 1.5 }), st('b', { g98e5: 1.55 }), st('c', { gasoleoA: 1.4 }), st('d', { g95e5: 1.6, g98e5: 1.58 })];
  const cerca = nearby(lista, { lat: 40.4, lon: -3.7, radiusKm: 5, fuel: 'gasolina' });
  assert.deepEqual(cerca.map((s) => s.id).sort(), ['a', 'b', 'd']);
  const r = enrich(cerca, { fuel: 'gasolina', program: undefined, litres: 10 });
  const porId = Object.fromEntries(r.map((x) => [x.station.id, x]));
  assert.equal(porId.b.price, 1.55);
  assert.equal(porId.b.fuelKey, 'g98e5');
  assert.equal(porId.d.price, 1.58, 'en d la 98 está más barata que la 95');
  assert.equal(porId.d.fuelKey, 'g98e5');
});

test('«Te aconsejo» nombra la del litro más barato cuando pierde por el desvío', async () => {
  const { recommend } = await import('../shared/ranking.js');
  const r = (id, effective, totalCost) => ({ station: { id, brand: id, distanceKm: 1 }, effective, price: effective, totalCost, pumpCost: totalCost, treboles: 0, open: true });
  const rec = recommend([r('PETROPRIX', 1.249, 50.04), r('ALCAMPO', 1.247, 50.16)]);
  assert.equal(rec.best.station.id, 'PETROPRIX');
  assert.equal(rec.litroMasBarato.station.id, 'ALCAMPO');
  assert.equal(recommend([r('A', 1.24, 49), r('B', 1.25, 50)]).litroMasBarato, null, 'si la aconsejada ya es la más barata, nada');
});

test('se ordena por lo que cuesta al llegar (desvío incluido), aunque otra tenga el surtidor más barato', async () => {
  const { enrich, recommend, sortResults } = await import('../shared/ranking.js');
  const st = (id, km, p) => ({ id, brand: id, lat: 0, lon: 0, distanceKm: km, prices: { gasoleoA: p }, schedule: 'L-D: 24H' });
  const list = enrich([st('LEJOS', 5, 1.230), st('CERCA', 0.3, 1.249)], { fuel: 'gasoleoA', litres: 40, consumption: 6 });
  assert.deepEqual(sortResults(list, 'total').map((r) => r.station.id), ['CERCA', 'LEJOS']);
  assert.equal(recommend(list).best.station.id, 'CERCA');
  assert.equal(recommend(list).litroMasBarato.station.id, 'LEJOS', 'se nombra la del surtidor más barato');
});

test('después de la fecha de las condiciones: se sigue calculando y «Te aconsejo» dice «oferta sin confirmar»', async () => {
  const { readFileSync } = await import('node:fs');
  const { programExpired, cloneProgram, percentFor } = await import('../shared/treboles.js');
  const p = cloneProgram();
  const enero = new Date(2027, 0, 2, 12);
  assert.ok(programExpired(p, enero));
  assert.ok(percentFor(p.official, enero) > 0, 'los tréboles se siguen contando');
  const render = readFileSync(new URL('../public/js/render.js', import.meta.url), 'utf8');
  const app = readFileSync(new URL('../public/js/app.js', import.meta.url), 'utf8');
  assert.match(render, /Oferta sin confirmar:/);
  assert.equal((app.match(/sinConfirmar: ofertaSinConfirmar\(\)/g) ?? []).length, 2, 'cerca y en ruta');
});
