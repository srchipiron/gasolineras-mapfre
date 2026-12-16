// Histórico propio de precios (server/historial.js): la flecha «sube/baja desde ayer» y la tendencia del precio medio
// siguen funcionando aunque la API del Ministerio esté caída.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { actualizarHistorial, preciosPorId, createHistorialLoader, DIAS_TENDENCIA } from '../server/historial.js';
import { StationStore, madridDate } from '../server/store.js';
import { TrendStore } from '../server/tendencia.js';

const quiet = { info() {}, warn() {}, error() {} };
const est = (id, prov, prices) => ({ id, idProvincia: prov, saleType: 'P', prices });
const copia = (updatedAt, precioA = 1.5) => ({
  updatedAt,
  stations: [est('1', '28', { gasoleoA: precioA, g95e5: 1.6 }), est('2', '28', { gasoleoA: precioA + 0.02 }), est('3', '08', { gasoleoA: 1.4 })],
});

test('primer día: guarda los precios de hoy y la media; aún no hay ayer', () => {
  const h = actualizarHistorial({}, copia('2026-12-14T09:45:00'));
  assert.equal(h.hoy.date, '2026-12-14');
  assert.deepEqual(h.hoy.prices['1'], { gasoleoA: 1.5, g95e5: 1.6 });
  assert.equal(h.ayer, null);
  assert.equal(h.tendencia.days['2026-12-14']['28'].gasoleoA, 1.51);
  assert.equal(h.tendencia.days['2026-12-14'].ES.gasoleoA, 1.4733);
});

test('durante el día, cada copia nueva sustituye a la de hoy (se queda la última del día)', () => {
  const h1 = actualizarHistorial({}, copia('2026-12-14T09:45:00', 1.5));
  const h2 = actualizarHistorial(h1, copia('2026-12-14T23:30:00', 1.45));
  assert.equal(h2.hoy.prices['1'].gasoleoA, 1.45);
  assert.equal(h2.ayer, null);
  assert.equal(Object.keys(h2.tendencia.days).length, 1);
});

test('al cambiar el día, lo de hoy pasa a ser ayer', () => {
  const h1 = actualizarHistorial({}, copia('2026-12-14T23:30:00', 1.45));
  const h2 = actualizarHistorial(h1, copia('2026-12-15T00:15:00', 1.47));
  assert.equal(h2.ayer.date, '2026-12-14');
  assert.equal(h2.ayer.prices['1'].gasoleoA, 1.45);
  assert.equal(h2.hoy.date, '2026-12-15');
  assert.deepEqual(Object.keys(h2.tendencia.days), ['2026-12-14', '2026-12-15']);
});

test('una copia más vieja que la de hoy (ficheros diarios de ayer) no estropea hoy ni ayer', () => {
  const h1 = actualizarHistorial({}, copia('2026-12-15T10:00:00', 1.47));
  const h2 = actualizarHistorial(h1, copia('2026-12-14T08:00:00', 1.3));
  assert.equal(h2.hoy.date, '2026-12-15');
  assert.equal(h2.hoy.prices['1'].gasoleoA, 1.47);
  assert.equal(h2.ayer, null);
  assert.ok(h2.tendencia.days['2026-12-14'], 'si faltaba la media de ese día, se aprovecha');
});

test(`la tendencia guarda como mucho ${DIAS_TENDENCIA} días`, () => {
  let h = {};
  for (let d = 1; d <= 45; d++) h = actualizarHistorial(h, copia(new Date(Date.UTC(2026, 10, d, 10)).toISOString().slice(0, 19)));
  const dias = Object.keys(h.tendencia.days);
  assert.equal(dias.at(-1), '2026-12-15');
  assert.ok(dias.length <= DIAS_TENDENCIA + 1);
  assert.ok(dias[0] >= '2026-11-14');
});

test('sin fecha o sin gasolineras, falla (y el trabajo no publica esa vuelta)', () => {
  assert.throws(() => actualizarHistorial({}, { updatedAt: '', stations: [est('1', '28', { gasoleoA: 1 })] }));
  assert.throws(() => actualizarHistorial({}, { updatedAt: '2026-12-14T10:00:00', stations: [] }));
  assert.deepEqual(preciosPorId([est('1', '28', {}), est('2', '28', { gasoleoA: 1 })]), { 2: { gasoleoA: 1 } });
});

test('el servidor lee ayer.json y tendencia.json de la misma rama que la copia', async () => {
  const pedidos = [];
  const ficheros = { 'ayer.json': { date: '2026-12-13', prices: { 1: { gasoleoA: 1.4 } } }, 'tendencia.json': { days: { '2026-12-13': {} } } };
  const fetchFn = async (url) => { pedidos.push(url); return ficheros[url.split('/').pop()]; };
  const h = createHistorialLoader({ copiaUrl: 'https://x.test/repo/datos/estaciones.json', fetchFn });
  assert.equal((await h.ayer('2026-12-13')).prices['1'].gasoleoA, 1.4);
  await assert.rejects(h.ayer('2026-12-12'), /no tiene los precios del 2026-12-12/, 'ayer.json de otro día no vale');
  assert.ok((await h.tendencia()).days['2026-12-13']);
  assert.equal(pedidos[0], 'https://x.test/repo/datos/ayer.json');
});

test('con el Ministerio caído, los precios de ayer salen del histórico propio', async () => {
  const ayer = madridDate(new Date(), -1);
  const store = new StationStore({
    load: async () => { throw new Error('503'); },
    loadPrev: async (_date, fecha) => ({ date: fecha, prices: { 1001: { gasoleoA: 1.499 } } }),
    refreshMs: 0,
    logger: quiet,
  });
  await store.ensurePrev();
  assert.equal(store.prev.date, ayer);
  assert.equal(store.prevFor('1001').gasoleoA, 1.499);
});

test('con el Ministerio caído todo el día, refrescar también trae los precios de ayer', async () => {
  const ayer = madridDate(new Date(), -1);
  const store = new StationStore({
    load: async () => { throw new Error('503'); },
    loadBackup: async () => ({ fecha: '15/12/2026 08:00:00', fetchedAt: new Date().toISOString(), via: 'github',
      stations: [{ id: '1001', lat: 40, lon: -3, prices: { gasoleoA: 1.45 } }] }),
    loadPrev: async (_date, fecha) => ({ date: fecha, prices: { 1001: { gasoleoA: 1.499 } } }),
    refreshMs: 0,
    logger: quiet,
  });
  await store.refresh().catch(() => {});
  await store.loadingPrev;
  assert.equal(store.prev?.date, ayer, 'sin descarga buena del Ministerio también hay precios de ayer');
});

test('la tendencia se rellena con el histórico propio antes de pedir días al Ministerio', async () => {
  const now = new Date('2026-12-15T12:00:00Z');
  let pedidosMinisterio = 0;
  const trend = new TrendStore({
    loadDay: async () => { pedidosMinisterio++; throw new Error('503'); },
    loadRemote: async () => ({ days: {
      [madridDate(now, -1)]: { 28: { gasoleoA: 1.5 }, ES: { gasoleoA: 1.52 } },
      [madridDate(now)]: { 28: { gasoleoA: 9 } }, // hoy no: hoy sale de los precios de ahora
    } }),
    days: 3, delayMs: 0, logger: quiet,
  });
  trend.days.set(madridDate(now, -2), { 28: { gasoleoA: 1.45 } });
  await trend.fill(now);
  assert.equal(trend.days.get(madridDate(now, -1))['28'].gasoleoA, 1.5);
  assert.equal(trend.days.get(madridDate(now, -2))['28'].gasoleoA, 1.45, 'no pisa lo que ya había');
  assert.ok(!trend.days.has(madridDate(now)));
  assert.equal(pedidosMinisterio, 1, 'lo que siga faltando se pide al Ministerio como siempre');
});
