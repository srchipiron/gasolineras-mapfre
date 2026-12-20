import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resumenGanado } from '../shared/ahorro.js';

const e = (o) => ({ date: '2026-12-10', litres: 40, price: 1.4, amount: 56, treboles: 1.68, ...o });

test('sin repostajes no hay resumen', () => {
  assert.equal(resumenGanado([]), null);
  assert.equal(resumenGanado(undefined), null);
});

test('suma los tréboles en euros y lo ahorrado frente a la media', () => {
  const r = resumenGanado([e({ areaAvg: 1.45 }), e({ treboles: 3.36 })], 1);
  assert.equal(r.n, 2);
  assert.equal(r.treboles, 5.04);
  assert.equal(r.enTreboles, 5.04);
  assert.equal(r.surtidor.total, 2); // (1,45 − 1,40) × 40 L
  assert.equal(r.total, 7.04);
});

test('el valor del trébol cuenta', () => {
  assert.equal(resumenGanado([e({})], 0.5).enTreboles, 0.84);
});

test('lo del surtidor con la empresa no cuenta (es suyo); los tréboles sí', () => {
  const r = resumenGanado([e({ areaAvg: 1.5, payer: 'company' })], 1);
  assert.equal(r.surtidor, null);
  assert.equal(r.total, 1.68);
});

test('si pagaste más que la media, resta', () => {
  const r = resumenGanado([e({ areaAvg: 1.35, treboles: 0 })], 1);
  assert.equal(r.total, -2);
});
