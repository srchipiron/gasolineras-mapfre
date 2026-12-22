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
