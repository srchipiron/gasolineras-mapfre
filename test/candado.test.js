// Candado: las condiciones de Club MAPFRE que usa la app.
// SOLO las cambia Javi (CLAUDE.md → Reglas). Si este test falla, alguien ha tocado un porcentaje o un tope: no se
// arregla cambiando el test, sino deshaciendo el cambio, salvo que Javi haya confirmado las condiciones nuevas
// (y entonces se cambian aquí también, en la misma petición, diciendo cuándo y cómo lo confirmó).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_PROGRAM } from '../shared/treboles.js';

test('candado: condiciones de tréboles confirmadas por Javi', () => {
  const o = DEFAULT_PROGRAM.official;
  assert.equal(o.percent, 3, '3 % el resto del mes');
  assert.equal(o.boostPercent, 6, '6 % del día 1 al 5');
  assert.equal(o.boostFromDay, 1);
  assert.equal(o.boostToDay, 5);
  assert.deepEqual({ ...DEFAULT_PROGRAM.manual, name: undefined, requirement: undefined, id: undefined },
    { ...o, name: undefined, requirement: undefined, id: undefined }, 'las marcadas a mano, igual que las oficiales');
  assert.deepEqual(DEFAULT_PROGRAM.cap, { perDay: 100, perWeek: 300 });
  assert.equal(DEFAULT_PROGRAM.trebolValue, 1);
  assert.deepEqual(DEFAULT_PROGRAM.excludedFuels, ['glp', 'gnc']);
  assert.equal(DEFAULT_PROGRAM.repsolCard, false);
  assert.deepEqual(DEFAULT_PROGRAM.rules, [], 'nada por marca');
});
