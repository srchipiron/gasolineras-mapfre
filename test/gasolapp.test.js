import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { convertGasolapp, createGasolappLoader, fechaMinetur, GASOLAPP_FUELS } from '../server/gasolapp.js';
import { byPriority } from '../server/copia.js';
import { fuentePrecios } from '../public/js/format.js';
import { StationStore } from '../server/store.js';
import { FUEL_BY_KEY } from '../shared/fuels.js';

const sample = JSON.parse(readFileSync(new URL('./fixtures/gasolapp-sample.json', import.meta.url)));
const quiet = { info() {}, warn() {}, error() {} };
const opts = { minStations: 1 };

test('la hora de GasolAPP (UTC) se pasa a hora peninsular, también en verano', () => {
  assert.equal(fechaMinetur('2026-12-08T00:07:00Z'), '08/12/2026 01:07:00');
  assert.equal(fechaMinetur('2026-07-01T22:30:00Z'), '02/07/2026 00:30:00');
});

test('los carburantes de GasolAPP que se usan existen en la app', () => {
  for (const key of Object.values(GASOLAPP_FUELS)) assert.ok(FUEL_BY_KEY[key], key);
});

test('la lista de GasolAPP se convierte al formato de la app', () => {
  const c = convertGasolapp(sample, opts);
  assert.equal(c.fecha, '08/12/2026 01:07:00');
  assert.equal(c.updatedAt, '2026-12-08T01:07:00');
  assert.equal(c.fetchedAt, '2026-12-08T00:07:00.000Z');
  const abla = c.stations.find((s) => s.id === '10241');
  assert.deepEqual(abla.prices, { g95e5: 1.529, gasoleoA: 1.769, g98e5: 1.919, gasoleoP: 1.979, adblue: 0.98, dieselRenovable: 1.655 });
  assert.equal(abla.province, 'Almería');
  assert.equal(abla.idProvincia, '04');
  assert.equal(abla.locality, 'Abla');
  assert.equal(abla.address, 'Carretera Nacional 324 Km. 268,1');
  assert.equal(abla.postalCode, '04510');
  assert.equal(abla.saleType, 'P');
  assert.equal(abla.lat, 37.14475);
});

test('los carburantes dudosos no se mezclan y lo roto se descarta', () => {
  const c = convertGasolapp(sample, opts);
  const abla = c.stations.find((s) => s.id === '10241');
  assert.ok(!('e10' in abla.prices) && !('h2' in abla.prices) && !Object.keys(abla.prices).includes('hidrogeno'));
  assert.ok(!c.stations.find((s) => s.id === '888'), 'sin precios: no sirve para comparar');
  assert.ok(!c.stations.find((s) => s.id === '999'), 'fuera de España (0, 0)');
  const inv = c.stations.find((s) => s.id === '777');
  assert.ok(inv && inv.lat > 36 && inv.lon < 0, 'latitud y longitud intercambiadas se corrigen, como con el Ministerio');
});

test('una respuesta rara de GasolAPP se rechaza', () => {
  assert.throws(() => convertGasolapp({ stations: [] }, opts), /cuándo/);
  assert.throws(() => convertGasolapp({ updatedAt: '2026-12-08T00:07:00Z' }, opts), /faltan/);
  assert.throws(() => convertGasolapp(sample), /muy pocas/, 'con el mínimo real, 3 gasolineras no valen');
});

test('el lector pide la lista al servidor de GasolAPP y la valida', async () => {
  const srv = createServer((req, res) => { res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(sample)); });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  try {
    const c = await createGasolappLoader({ url: `http://127.0.0.1:${srv.address().port}/s`, minStations: 1 })();
    assert.equal(c.via, 'gasolapp');
    assert.equal(c.stations.length, 3);
  } finally {
    srv.close();
  }
});

test('la reserva sigue un orden: copia buena de GitHub, luego GasolAPP, luego una copia vieja', async () => {
  const now = () => Date.parse('2026-12-08T12:00:00Z');
  const llamadas = [];
  const copia = (fetchedAt) => async () => { llamadas.push('github'); return { fetchedAt, via: 'github' }; };
  const gasolapp = async () => { llamadas.push('gasolapp'); return { fetchedAt: '2026-12-08T11:50:00.000Z', via: 'gasolapp' }; };
  const mala = async () => { throw new Error('caída'); };

  // Copia reciente: se usa y a GasolAPP ni se le pregunta (no dependemos de ella ni la molestamos).
  let r = await byPriority({ copia: copia('2026-12-08T10:00:00.000Z'), gasolapp, now })();
  assert.equal(r.via, 'github');
  assert.deepEqual(llamadas, ['github']);

  // Copia de hace más de 24 h: GasolAPP.
  llamadas.length = 0;
  r = await byPriority({ copia: copia('2026-12-06T10:00:00.000Z'), gasolapp, now })();
  assert.equal(r.via, 'gasolapp');

  // Sin copia (todavía no existe, o falla): GasolAPP.
  assert.equal((await byPriority({ copia: mala, gasolapp, now })()).via, 'gasolapp');
  assert.equal((await byPriority({ copia: null, gasolapp, now })()).via, 'gasolapp');

  // Copia vieja y GasolAPP caída: mejor la copia vieja que nada.
  assert.equal((await byPriority({ copia: copia('2026-12-01T10:00:00.000Z'), gasolapp: mala, now })()).via, 'github');

  // Nada responde: falla diciendo el motivo de cada una.
  await assert.rejects(byPriority({ copia: mala, gasolapp: mala, now })(), /copia: caída · GasolAPP: caída/);
  await assert.rejects(byPriority({ now })(), /ninguna reserva/);
});

test('la app dice de dónde vienen los precios', () => {
  assert.deepEqual(fuentePrecios(null), { stale: false, fuente: '' });
  assert.match(fuentePrecios({ stale: false }).fuente, /Ministerio.*oficial/);
  assert.match(fuentePrecios({ demo: true }).fuente, /inventados/);
  assert.equal(fuentePrecios({ stale: true, backupVia: 'gasolapp' }).stale, true);
  assert.match(fuentePrecios({ stale: true, backupVia: 'gasolapp' }).fuente, /GasolAPP/);
  assert.match(fuentePrecios({ stale: true, backupVia: 'github' }).fuente, /copia buena del Ministerio/);
  assert.match(fuentePrecios({ stale: true, backupVia: null }).fuente, /descarga buena del Ministerio/);
  assert.ok(!/GasolAPP/.test(fuentePrecios({ stale: false }).fuente), 'con el Ministerio funcionando no sale GasolAPP');
});

test('el almacén dice de dónde vienen los precios de reserva', async () => {
  const c = { ...convertGasolapp(sample, opts), via: 'gasolapp' };
  const store = new StationStore({ load: async () => { throw new Error('503'); }, loadBackup: async () => c, refreshMs: 0, logger: quiet });
  await store.init();
  const s = store.status();
  assert.equal(s.stale, true);
  assert.equal(s.usingBackup, true);
  assert.equal(s.backupVia, 'gasolapp');
});
