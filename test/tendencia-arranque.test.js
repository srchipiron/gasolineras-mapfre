// Al arrancar (Render dormido), la tendencia salía vacía durante 90 segundos: el histórico de la copia de GitHub, que
// es un fichero pequeño, se carga ya; lo que se pide al Ministerio sigue esperando.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TrendStore } from '../server/tendencia.js';
import { madridDate } from '../server/store.js';

test('tendencia: el histórico de la copia está nada más arrancar, sin pedir nada al Ministerio', async () => {
  const ayer = madridDate(new Date(), -1);
  let alMinisterio = 0;
  const t = new TrendStore({
    loadDay: async () => { alMinisterio += 1; throw new Error('no toca'); },
    loadRemote: async () => ({ days: { [ayer]: { 28: { gasoleoA: 1.5 } } } }),
    logger: {},
  });
  await t.init({ startDelayMs: 60_000 });
  await new Promise((r) => setImmediate(r));
  const serie = t.series({ province: '28', fuel: 'gasoleoA' });
  t.stop();
  assert.equal(serie.at(-2).avg, 1.5);
  assert.equal(alMinisterio, 0);
});
