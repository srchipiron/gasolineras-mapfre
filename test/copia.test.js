import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { StationStore } from '../server/store.js';
import { buildCopia, validateCopia, createCopiaLoader, MIN_ESTACIONES } from '../server/copia.js';

const raw = JSON.parse(readFileSync(new URL('./fixtures/minetur-sample.json', import.meta.url)));
const quiet = { info() {}, warn() {}, error() {} };
const down = async () => { throw new Error('sedeaplicaciones.minetur.gob.es respondió 503'); };

/** Una copia como la que publica GitHub, con `n` gasolineras. */
function copia(n = 3, fetchedAt = '2026-12-07T10:00:00.000Z') {
  const base = buildCopia(raw, new Date(fetchedAt), { minStations: 1 });
  const stations = Array.from({ length: n }, (_, i) => ({ ...base.stations[i % base.stations.length], id: `c${i}` }));
  return { ...base, stations };
}

test('la copia se construye con el formato de la caché del servidor', () => {
  const c = buildCopia(raw, new Date('2026-12-07T10:00:00Z'), { minStations: 1 });
  assert.deepEqual(Object.keys(c).sort(), ['fecha', 'fetchedAt', 'stations', 'updatedAt']);
  assert.equal(c.fetchedAt, '2026-12-07T10:00:00.000Z');
  assert.ok(c.stations.length > 0);
});

test('una copia rota no se acepta: pocas gasolineras, sin fecha o mal formadas', () => {
  assert.throws(() => buildCopia(raw), /muy pocas/, 'con la muestra pequeña no llega al mínimo real');
  assert.ok(MIN_ESTACIONES >= 1000);
  const ok = copia();
  assert.equal(validateCopia(ok, { minStations: 1 }), ok);
  assert.throws(() => validateCopia(null), /no es válida/);
  assert.throws(() => validateCopia({ ...ok, fecha: '' }, { minStations: 1 }), /fecha/);
  assert.throws(() => validateCopia({ ...ok, fetchedAt: 'ayer' }, { minStations: 1 }), /cuándo/);
  assert.throws(() => validateCopia({ ...ok, stations: [{ id: 'x', lat: NaN, lon: 1, prices: {} }] }, { minStations: 1 }), /mal formadas/);
});

test('si el Ministerio falla y no hay nada guardado, la app arranca con la copia y avisa', async () => {
  const c = copia();
  const store = new StationStore({ load: down, loadBackup: async () => c, refreshMs: 0, logger: quiet });
  await store.init();
  assert.equal(store.ready, true);
  assert.equal(store.stations.length, c.stations.length);
  const s = store.status();
  assert.equal(s.stale, true, 'aviso visible: no son precios de ahora');
  assert.equal(s.usingBackup, true);
  assert.equal(s.fecha, c.fecha);
  assert.equal(s.fetchedAt, c.fetchedAt);
  assert.match(s.lastError.message, /503/);
});

test('cuando el Ministerio vuelve, se quita el aviso', async () => {
  let up = false;
  const store = new StationStore({ load: async () => { if (!up) throw new Error('503'); return raw; }, loadBackup: async () => copia(), refreshMs: 0, logger: quiet });
  await store.init();
  assert.equal(store.status().stale, true);
  up = true;
  await store.refresh();
  const s = store.status();
  assert.equal(s.stale, false);
  assert.equal(s.usingBackup, false);
  assert.equal(s.lastError, null);
});

test('la copia nunca pisa unos precios más recientes que ya tenemos', async () => {
  let up = true;
  const store = new StationStore({ load: async () => { if (!up) throw new Error('503'); return raw; }, loadBackup: async () => copia(3, '2020-01-01T00:00:00.000Z'), refreshMs: 0, logger: quiet });
  await store.init();
  const mine = store.fetchedAt;
  const count = store.stations.length;
  up = false;
  await assert.rejects(store.refresh(), /503/);
  assert.equal(store.fetchedAt, mine);
  assert.equal(store.stations.length, count);
  assert.equal(store.status().usingBackup, false);
  assert.equal(store.status().stale, true, 'los precios son los de antes y el Ministerio falla ahora');
});

test('una copia más reciente que unos precios viejos del disco sí los sustituye', async () => {
  const store = new StationStore({ load: down, loadBackup: async () => copia(5, '2026-12-07T12:00:00.000Z'), refreshMs: 0, logger: quiet });
  store.setData({ fecha: 'vieja', updatedAt: null, stations: copia(2).stations }, '2026-12-01T00:00:00.000Z');
  await store.refresh();
  assert.equal(store.stations.length, 5);
  assert.equal(store.usingBackup, true);
});

test('si fallan el Ministerio y las reservas, el estado dice por qué fallaron', async () => {
  const store = new StationStore({ load: down, loadBackup: async () => { throw new Error('universodrago.com respondió 403'); }, refreshMs: 0, logger: quiet });
  await store.init();
  const s = store.status();
  assert.match(s.backupError.message, /403/);
  assert.equal(s.usingBackup, false);
});

test('si fallan el Ministerio y la copia, sigue sin datos y no se inventa nada', async () => {
  const store = new StationStore({ load: down, loadBackup: down, refreshMs: 0, logger: quiet });
  await store.init();
  assert.equal(store.ready, false);
  assert.equal(store.status().stale, false, 'sin precios no hay nada que avisar: sale la pantalla de espera');
  assert.match(store.status().lastError.message, /503/);
});

test('sin copia configurada (demo, COPIA_URL=off) todo sigue como antes', async () => {
  const store = new StationStore({ load: down, refreshMs: 0, logger: quiet });
  await assert.rejects(store.refresh(), /503/);
  assert.equal(store.ready, false);
});

test('un rechazo de Cloudflare deja su Ray ID en el error, para que el dueño del servidor lo localice', async () => {
  const srv = createServer((req, res) => { res.statusCode = 403; res.setHeader('cf-ray', '9abc123def456-MAD'); res.end('bloqueado'); });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  try {
    await assert.rejects(createCopiaLoader({ url: `http://127.0.0.1:${srv.address().port}/x`, minStations: 1 })(), /403 \(Cloudflare, Ray ID 9abc123def456-MAD\)/);
  } finally {
    srv.close();
  }
});

test('el lector de la copia valida lo que descarga', async () => {
  const bueno = copia();
  let body = JSON.stringify(bueno);
  const srv = createServer((req, res) => { res.setHeader('content-type', 'application/json'); res.end(body); });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const url = `http://127.0.0.1:${srv.address().port}/estaciones.json`;
  try {
    assert.deepEqual(await createCopiaLoader({ url, minStations: 1 })(), { ...bueno, via: 'github' });
    await assert.rejects(createCopiaLoader({ url })(), /muy pocas/, 'con el mínimo real, 3 gasolineras no valen');
    body = '<html>404</html>';
    await assert.rejects(createCopiaLoader({ url, minStations: 1 })(), /no es JSON/);
  } finally {
    srv.close();
  }
});

const hace = (min) => new Date(Date.now() - min * 60_000).toISOString();

test('con una copia de GitHub de más de 45 min se prueba una fuente en directo en segundo plano', async () => {
  const vieja = { ...copia(5, hace(120)), via: 'github', origen: 'geoportal' };
  const directo = { ...copia(7, hace(1)), via: 'geoportal' };
  let llamadas = 0;
  let abrir;
  const puerta = new Promise((r) => { abrir = r; });
  const store = new StationStore({ load: down, loadBackup: async () => vieja, loadLive: async () => { llamadas++; await puerta; return directo; }, refreshMs: 0, logger: quiet });
  await store.init();
  assert.equal(store.ready, true, 'la respuesta no espera a la fuente en directo');
  assert.equal(store.status().backupVia, 'github');
  assert.equal(store.status().backupOrigin, 'geoportal');
  abrir();
  await store.upgrading;
  assert.equal(llamadas, 1);
  assert.equal(store.status().backupVia, 'geoportal');
  assert.equal(store.stations.length, 7);
  assert.equal(store.status().stale, true, 'sigue sin ser el Ministerio: el aviso sigue');
});

test('con una copia reciente no se molesta al Geoportal, y si falla en directo se queda la copia y se anota el motivo', async () => {
  let llamadas = 0;
  const reciente = new StationStore({ load: down, loadBackup: async () => ({ ...copia(5, hace(10)), via: 'github' }), loadLive: async () => { llamadas++; return copia(9); }, refreshMs: 0, logger: quiet });
  await reciente.init();
  assert.equal(await reciente.upgrading, null);
  assert.equal(llamadas, 0);

  const store = new StationStore({ load: down, loadBackup: async () => ({ ...copia(5, hace(120)), via: 'github' }), loadLive: async () => { throw new Error('503 (gasoleoA)'); }, refreshMs: 0, logger: quiet });
  await store.init();
  await store.upgrading;
  assert.equal(store.stations.length, 5);
  assert.equal(store.status().backupVia, 'github');
  assert.equal(store.lastError.message.includes('503'), true);
  assert.match(store.backupError.message, /en directo: 503 \(gasoleoA\)/);
});

test('el aviso dice la fuente real: la copia lleva su origen y las otras fuentes tienen nombre propio', async () => {
  const { fuentePrecios } = await import('../public/js/format.js');
  assert.match(fuentePrecios({ stale: true, backupVia: 'github', backupOrigin: 'geoportal' }).fuente, /GitHub, bajada del Geoportal/);
  assert.match(fuentePrecios({ stale: true, backupVia: 'github', backupOrigin: 'excel' }).fuente, /GitHub, del Excel del Geoportal/);
  assert.match(fuentePrecios({ stale: true, backupVia: 'github', backupOrigin: 'ministerio' }).fuente, /copia buena del Ministerio/);
  assert.match(fuentePrecios({ stale: true, backupVia: 'excel' }).fuente, /Excel del Geoportal/);
  assert.match(fuentePrecios({ stale: true, backupVia: 'gps' }).fuente, /ficheros GPS.*una vez al día/);
});

test('el aviso de arriba son dos líneas cortas: título y detalle con hora y fuente corta', async () => {
  const { avisoMinisterio } = await import('../public/js/format.js');
  const a = avisoMinisterio({ stale: true, backupVia: 'github', backupOrigin: 'geoportal' }, '18:05');
  assert.equal(a.titulo, '⚠️ Precios sin actualizar');
  assert.equal(a.detalle, 'Precios de las 18:05 · copia guardada');
  assert.match(a.ayuda, /copia guardada en GitHub, bajada del Geoportal/, 'el texto completo, al pulsar');
  assert.ok(a.detalle.length < 50, 'cabe en una línea en un móvil');
  assert.equal(avisoMinisterio({ stale: true, backupVia: 'geoportal' }, null).detalle, 'Pueden no ser de ahora · Geoportal');
  assert.match(avisoMinisterio({ stale: true, backupVia: 'excel' }, '16:00').detalle, /Excel del Geoportal/);
  assert.match(avisoMinisterio({ stale: true, backupVia: 'gps' }, '00:31').detalle, /ficheros GPS, diarios/);
});

test('sin aviso si los precios de la reserva son de ahora; con aviso si son viejos o de los ficheros diarios', async () => {
  const { avisoMinisterio, AVISO_DESDE_MIN } = await import('../public/js/format.js');
  const copia = { stale: true, backupVia: 'github', backupOrigin: 'geoportal' };
  assert.equal(avisoMinisterio(copia, '09:45', 5), null, 'precios de hace 5 min: nada que avisar');
  assert.equal(avisoMinisterio({ stale: true, backupVia: 'geoportal' }, '09:45', AVISO_DESDE_MIN), null);
  assert.match(avisoMinisterio(copia, '06:00', AVISO_DESDE_MIN + 1).titulo, /sin actualizar/);
  assert.ok(avisoMinisterio(copia, null, null), 'si no se sabe la hora, se avisa');
  assert.ok(avisoMinisterio({ stale: true, backupVia: 'gps' }, '09:45', 5), 'los diarios siempre avisan');
  assert.ok(avisoMinisterio({ stale: true, backupVia: 'github', backupOrigin: 'gps' }, '09:45', 5));
});

test('la franja de arriba muestra la gasolinera aconsejada con su precio y distancia, y se abre con data-open', async () => {
  const { mejorOpcionHtml } = await import('../public/js/format.js');
  assert.equal(mejorOpcionHtml(null), '');
  assert.equal(mejorOpcionHtml({ best: null }), '');
  const rec = { company: false, best: { effective: 1.479, price: 1.499, mapfre: true, station: { id: '9462', brand: 'CEPSA <b>', distanceKm: 1.1 } } };
  const h = String(mejorOpcionHtml(rec).value);
  assert.match(h, /data-open="9462"/);
  assert.match(h, /💶 Te aconsejo/);
  assert.match(h, /🍀 /);
  assert.match(h, /1,479/, 'en tu coche el precio efectivo (con tréboles)');
  assert.ok(!h.includes('CEPSA <b>'), 'el texto de la marca va escapado');
  const tercero = String(mejorOpcionHtml({ ...rec, company: true }).value);
  assert.match(tercero, /🍀 Te aconsejo/);
  assert.match(tercero, /1,499/, 'en el modo «Más tréboles» el precio de surtidor');
});

test('los minutos de camino se dicen en llano, y la franja de arriba los muestra', async () => {
  const { minutos, mejorOpcionHtml } = await import('../public/js/format.js');
  assert.equal(minutos(0), '1 min', 'nunca «0 min»');
  assert.equal(minutos(3.4), '3 min');
  assert.equal(minutos(59.6), '1 h 00');
  assert.equal(minutos(65), '1 h 05');
  assert.equal(minutos(125), '2 h 05');
  assert.equal(minutos(NaN), '');
  assert.equal(minutos(-4), '');
  const rec = { company: false, best: { effective: 1.479, mapfre: false, etaMin: 14, station: { id: '1', brand: 'X', distanceKm: 9.5 } } };
  assert.match(String(mejorOpcionHtml(rec).value), /9,5 km · 14 min/);
  const sin = { ...rec, best: { ...rec.best, etaMin: undefined } };
  assert.ok(!/ min/.test(String(mejorOpcionHtml(sin).value).replace(/min-height/g, '')), 'sin tiempo no se inventa');
});

test('la línea «Origen» dice de dónde salen los precios en palabras llanas', async () => {
  const { fuentePrecios } = await import('../public/js/format.js');
  assert.equal(fuentePrecios({ stale: false }).origen, 'Ministerio (oficial, en directo)');
  assert.equal(fuentePrecios({ stale: true, backupVia: 'geoportal' }).origen, 'web del mapa del Ministerio');
  assert.equal(fuentePrecios({ stale: true, backupVia: 'github', backupOrigin: 'geoportal' }).origen, 'web del mapa del Ministerio (copia guardada)');
  assert.equal(fuentePrecios({ stale: true, backupVia: 'github', backupOrigin: 'ministerio' }).origen, 'Ministerio (copia guardada)');
  assert.equal(fuentePrecios({ stale: true, backupVia: 'gps' }).origen, 'ficheros diarios del Ministerio');
  assert.equal(fuentePrecios({ stale: true, backupVia: null }).origen, 'última descarga del Ministerio');
  assert.equal(fuentePrecios({ demo: true }).origen, 'demostración (inventados)');
});

test('la aconsejada sin tréboles lo dice claro (p. ej. un Alcampo)', async () => {
  const { sinTreboles, mejorOpcionHtml } = await import('../public/js/format.js');
  assert.equal(sinTreboles({ mapfre: true, treboles: 1.2 }), '');
  assert.match(sinTreboles({ mapfre: false, treboles: 0 }), /no es de Club MAPFRE/);
  assert.match(sinTreboles({ mapfre: true, treboles: 0 }), /tope/);
  const st = { id: '1', brand: 'ALCAMPO', distanceKm: 2 };
  assert.match(String(mejorOpcionHtml({ best: { station: st, effective: 1.35, price: 1.35, treboles: 0, mapfre: false } }).value), /sin tréboles/);
  assert.doesNotMatch(String(mejorOpcionHtml({ best: { station: st, effective: 1.35, price: 1.4, treboles: 1.2, mapfre: true } }).value), /sin tréboles/);
});

test('en «Más tréboles», si las dos son de la misma marca, se dice la calle', async () => {
  const { nombreFrase } = await import('../public/js/format.js');
  const a = { id: '1', brand: 'REPSOL', address: 'Calle Mayor, 3' };
  const b = { id: '2', brand: 'Repsol ', address: 'Avenida de América, 100' };
  const c = { id: '3', brand: 'CEPSA', address: 'Calle Real, 1' };
  assert.equal(nombreFrase(a, b), 'REPSOL (Calle Mayor, 3)');
  assert.equal(nombreFrase(a, c), 'REPSOL');
  assert.equal(nombreFrase(a, a), 'REPSOL', 'la misma gasolinera no se compara consigo');
  assert.equal(nombreFrase(a, null), 'REPSOL');
  const larga = { id: '4', brand: 'REPSOL', address: 'Carretera Nacional N-VI Madrid-A Coruña, punto kilométrico 23,500' };
  assert.ok(nombreFrase(larga, a).length <= 'REPSOL ()'.length + 40);
  assert.match(nombreFrase(larga, a), /…\)$/);
});

test('si el Ministerio vuelve mientras se baja la fuente en directo, la descarga lenta no pisa sus precios', async () => {
  const vieja = { ...copia(5, hace(120)), via: 'github' };
  const directo = { ...copia(7, hace(1)), via: 'geoportal' };
  let abrir;
  const puerta = new Promise((r) => { abrir = r; });
  let caido = true;
  const store = new StationStore({ load: async () => { if (caido) return down(); return raw; }, loadBackup: async () => vieja, loadLive: async () => { await puerta; return directo; }, refreshMs: 0, logger: quiet });
  await store.init();
  caido = false;
  await store.refresh();
  assert.equal(store.usingBackup, false, 'el Ministerio ha vuelto');
  abrir();
  await store.upgrading;
  assert.equal(store.usingBackup, false, 'sigue con el Ministerio');
  assert.notEqual(store.stations.length, 7);
});
