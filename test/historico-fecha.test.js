// El último punto del histórico es «hoy» en España, aunque el servidor (Render) vaya en UTC.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHistory } from '../server/services.js';

const hist = (pedidas) => createHistory({
  cacheDir: null,
  logger: { warn() {} },
  client: { fetchHistMunicipio: async (d) => { pedidas.push(d); throw new Error('sin datos'); } },
});

test('a las 0:30 del 25/12 en España (23:30 UTC del 24) el precio de hoy es del 25', async () => {
  const pedidas = [];
  const now = new Date('2026-12-24T23:30:00Z');
  const { series } = await hist(pedidas).forStation({ id: '1', idMunicipio: '99', prices: { gasoleoA: 1.4 } }, 3, now);
  assert.deepEqual(series, [{ date: '2026-12-25', prices: { gasoleoA: 1.4 } }]);
  const dias = pedidas.map((d) => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`).sort();
  assert.deepEqual(dias, ['2026-12-22', '2026-12-23', '2026-12-24']);
});

test('sin municipio, el único punto también es el día de España', async () => {
  const { series } = await hist([]).forStation({ id: '1', prices: {} }, 30, new Date('2026-06-30T22:30:00Z'));
  assert.equal(series[0].date, '2026-07-01');
});
