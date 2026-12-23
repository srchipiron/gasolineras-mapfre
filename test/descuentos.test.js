import { test } from 'node:test';
import assert from 'node:assert/strict';
import { descuentoDe, limpiarDescuentos, compararDescuento } from '../shared/descuentos.js';
import { enrich, sortResults } from '../shared/ranking.js';
import { cloneProgram } from '../shared/treboles.js';

test('el descuento de una marca vale para todos sus rótulos, como palabra entera', () => {
  const l = [{ marca: 'Alcampo', cts: 3 }];
  for (const r of ['ALCAMPO', 'ALCAMPO VIGO', 'E.S. ALCAMPO SANT BOI', 'ALCAMPO, S.A.', 'alcampo']) assert.equal(descuentoDe(r, l), 0.03, r);
  assert.equal(descuentoDe('ALCAMPOS FALSOS', l), 0);
  assert.equal(descuentoDe('REPSOL', l), 0);
  assert.equal(descuentoDe('ALCAMPO', []), 0);
});

test('limpiar: sin marca o sin céntimos fuera, tope de 50, la misma marca se queda con la última', () => {
  assert.deepEqual(limpiarDescuentos([{ marca: '', cts: 3 }, { marca: 'Alcampo', cts: 0 }, { marca: 'Bp', cts: '2,5' }, { marca: 'X', cts: 900 }, { marca: 'alcampo', cts: 3 }, { marca: 'ALCAMPO', cts: 4 }]),
    [{ marca: 'Bp', cts: 2.5 }, { marca: 'X', cts: 50 }, { marca: 'ALCAMPO', cts: 4 }]);
  assert.deepEqual(limpiarDescuentos('nada'), []);
});

test('con el descuento, la gasolinera sube en «Mejor para ti»; el precio sigue siendo el del surtidor', () => {
  const st = (id, brand, km, p) => ({ id, brand, lat: 0, lon: 0, distanceKm: km, prices: { gasoleoA: p }, schedule: 'L-D: 24H' });
  const lista = [st('1', 'PETROPRIX', 0.3, 1.249), st('2', 'ALCAMPO', 1.3, 1.247)];
  const base = { fuel: 'gasoleoA', litres: 40, consumption: 6 };
  assert.equal(sortResults(enrich(lista, base), 'total')[0].station.id, '1');
  const con = enrich(lista, { ...base, descuentos: [{ marca: 'Alcampo', cts: 3 }] });
  const alc = con.find((r) => r.station.id === '2');
  assert.equal(alc.price, 1.247);
  assert.ok(Math.abs(alc.pagado - 1.217) < 1e-9);
  assert.equal(alc.descuento, 0.03);
  assert.equal(sortResults(con, 'total')[0].station.id, '2');
});

test('en una adherida no se suman tréboles y descuento: cuenta el que más ahorra', () => {
  const st = { id: '9', brand: 'GALP', lat: 0, lon: 0, distanceKm: 1, prices: { gasoleoA: 1.5 }, schedule: 'L-D: 24H' };
  const opts = { fuel: 'gasoleoA', litres: 40, consumption: 6, program: cloneProgram(), now: new Date(2026, 11, 20, 12),
    official: { provinces: [], stations: { 9: { tipo: 'colaboradora', nombre: 'GALP' } } } };
  const [solo] = enrich([st], opts);
  assert.ok(solo.treboles > 0);
  const [poco] = enrich([st], { ...opts, descuentos: [{ marca: 'Galp', cts: 1 }] });
  assert.equal(poco.descuento, 0, '1 cént. ahorra menos que el 3 % en tréboles');
  assert.ok(poco.treboles > 0);
  const [mucho] = enrich([st], { ...opts, descuentos: [{ marca: 'Galp', cts: 10 }] });
  assert.equal(mucho.descuento, 0.1);
  assert.equal(mucho.treboles, 0);
  assert.equal(mucho.mapfre, false);
});

test('ficha: tu descuento se compara con los tréboles, no se suma', () => {
  assert.equal(compararDescuento({ price: 1.4, dto: 0 }), null);
  assert.equal(compararDescuento({ price: 1.4, dto: 0.1 }).usa, true, 'sin tréboles aquí, vale tu descuento');
  assert.ok(Math.abs(compararDescuento({ price: 1.4, dto: 0.1 }).con - 1.3) < 1e-9);
  assert.equal(compararDescuento({ price: 1.4, dto: 0.1, conTreboles: 1.358 }).usa, true);
  assert.equal(compararDescuento({ price: 1.4, dto: 0.02, conTreboles: 1.358 }).usa, false, 'los tréboles ahorran más');
});
