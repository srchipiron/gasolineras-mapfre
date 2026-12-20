import { test } from 'node:test';
import assert from 'node:assert/strict';
import { claveTesela, teselasCerca, hacerTeselas, respuestaCerca, nearby, pedirCerca, estacionesDeGitHub } from '../shared/cerca.js';

const st = (id, lat, lon, prices = { gasoleoA: 1.4 }, extra = {}) => ({ id, brand: `G${id}`, lat, lon, prices, ...extra });
const copia = {
  fecha: '20/12/2026 15:08:00', updatedAt: '2026-12-20T15:08:00', fetchedAt: '2026-12-20T14:13:27Z',
  stations: [st('1', 40.42, -3.70), st('2', 40.45, -3.68, { g95e5: 1.5 }), st('3', 40.52, -3.70), st('4', 41.65, -0.88)],
};

test('las teselas son cuadrados de medio grado', () => {
  assert.equal(claveTesela(40.42, -3.70), '80_-8');
  assert.equal(claveTesela(40.52, -3.70), '81_-8');
  // Un radio pequeño en medio de una tesela, solo esa; en el borde, las de al lado.
  assert.deepEqual(teselasCerca(40.25, -3.75, 2), ['80_-8']);
  assert.deepEqual(teselasCerca(40.49, -3.75, 5).sort(), ['80_-8', '81_-8']);
});

test('hacerTeselas reparte las estaciones y añade los precios de ayer', () => {
  const t = hacerTeselas(copia, { date: '2026-12-19', prices: { 1: { gasoleoA: 1.45 } } });
  assert.deepEqual(Object.keys(t).sort(), ['80_-8', '81_-8', '83_-2']);
  assert.equal(t['80_-8'].stations.length, 2);
  assert.deepEqual(t['80_-8'].stations[0].prev, { gasoleoA: 1.45 });
  assert.equal(t['80_-8'].stations[1].prev, undefined);
  assert.equal(t['80_-8'].prevDate, '2026-12-19');
  assert.equal(hacerTeselas(copia)['80_-8'].prevDate, null);
});

test('respuestaCerca responde igual que el servidor', () => {
  const t = hacerTeselas(copia);
  const p = { lat: 40.42, lon: -3.70, radius: 15, fuel: 'gasoleoA' };
  const r = respuestaCerca([t['80_-8'], t['81_-8'], null], p);
  assert.equal(r.via, 'github');
  assert.equal(r.fecha, copia.fecha);
  assert.deepEqual(r.stations, nearby(copia.stations, { ...p, radiusKm: 15 }));
  assert.deepEqual(r.stations.map((s) => s.id), ['1', '3']); // la 2 no tiene diésel; la 4 está en Zaragoza
  assert.equal(respuestaCerca([null, null], p), null);
});

test('estacionesDeGitHub pide solo las teselas de la zona; las que no existen no rompen', async () => {
  const t = hacerTeselas(copia);
  const pedidas = [];
  const fetchFn = async (url) => {
    pedidas.push(url);
    const k = url.split('/').pop().replace('.json', '');
    return t[k] ? { ok: true, status: 200, json: async () => t[k] } : { ok: false, status: 404 };
  };
  const r = await estacionesDeGitHub({ lat: 40.49, lon: -3.75, radius: 12, fuel: 'gasoleoA' }, { fetchFn, base: 'x/' });
  assert.deepEqual(pedidas.sort(), ['x/80_-8.json', 'x/81_-8.json']);
  assert.deepEqual(r.stations.map((s) => s.id), ['3', '1']);
});

const dormir = (ms, v, falla) => new Promise((ok, ko) => setTimeout(() => (falla ? ko(v) : ok(v)), ms));

test('si el servidor contesta a tiempo, no se toca GitHub', async () => {
  let gh = 0;
  const r = await pedirCerca({}, { pedirServidor: () => dormir(5, { stations: [1] }), pedirGitHub: async () => { gh++; }, plazoMs: 50 });
  assert.deepEqual(r.data, { stations: [1] });
  assert.equal(gh, 0);
});

test('si el servidor tarda, sale la copia de GitHub y queda la petición al servidor', async () => {
  const r = await pedirCerca({}, { pedirServidor: () => dormir(80, { stations: ['s'] }), pedirGitHub: async () => ({ stations: ['g'], via: 'github' }), plazoMs: 10 });
  assert.deepEqual(r.data.stations, ['g']);
  assert.deepEqual((await r.servidor).stations, ['s']);
});

test('si el servidor está despertando (502), GitHub; si da otro error, el error', async () => {
  const gh = async () => ({ stations: ['g'] });
  const r = await pedirCerca({}, { pedirServidor: () => dormir(1, Object.assign(new Error('x'), { status: 502 }), true), pedirGitHub: gh, plazoMs: 50 });
  assert.deepEqual(r.data.stations, ['g']);
  assert.equal(r.servidor, null);
  await assert.rejects(pedirCerca({}, { pedirServidor: () => dormir(1, Object.assign(new Error('mal'), { status: 400 }), true), pedirGitHub: gh, plazoMs: 50 }), /mal/);
});

test('sin copia de GitHub, se espera al servidor como siempre', async () => {
  const r = await pedirCerca({}, { pedirServidor: () => dormir(30, { stations: ['s'] }), pedirGitHub: async () => { throw new Error('sin red'); }, plazoMs: 5 });
  assert.deepEqual(r.data.stations, ['s']);
  const err = Object.assign(new Error('despertando'), { status: 503 });
  await assert.rejects(pedirCerca({}, { pedirServidor: () => dormir(1, err, true), pedirGitHub: async () => null, plazoMs: 50 }), /despertando/);
});

test('en el modo demostración no se usa GitHub', async () => {
  let gh = 0;
  const r = await pedirCerca({}, { pedirServidor: () => dormir(20, { stations: ['s'] }), pedirGitHub: async () => { gh++; }, plazoMs: 1, usarGitHub: false });
  assert.deepEqual(r.data.stations, ['s']);
  assert.equal(gh, 0);
});
