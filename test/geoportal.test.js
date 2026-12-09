import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { convertGeoportal, createGeoportalLoader, fechaMinetur, idProvincia, searchBody, GEOPORTAL_FUELS } from '../server/geoportal.js';
import { byPriority } from '../server/copia.js';
import { fuentePrecios } from '../public/js/format.js';
import { StationStore } from '../server/store.js';
import { FUEL_BY_KEY } from '../shared/fuels.js';

const sample = JSON.parse(readFileSync(new URL('./fixtures/geoportal-sample.json', import.meta.url)));
const quiet = { info() {}, warn() {}, error() {} };
const opts = { minStations: 1 };
const now = new Date('2026-12-09T12:40:00Z'); // 13:40 peninsular
const datos = () => ({ g95e5: sample['1'].estaciones, gasoleoA: sample['4'].estaciones, adblue: sample['26'].estaciones });

test('la hora se da en hora peninsular, también en verano', () => {
  assert.equal(fechaMinetur(new Date('2026-12-08T00:07:00Z')), '08/12/2026 01:07:00');
  assert.equal(fechaMinetur(new Date('2026-07-01T22:30:00Z')), '02/07/2026 00:30:00');
});

test('los carburantes del Geoportal que se usan existen en la app y no se repiten', () => {
  for (const f of GEOPORTAL_FUELS) assert.ok(FUEL_BY_KEY[f.key], f.key);
  assert.equal(new Set(GEOPORTAL_FUELS.map((f) => f.id)).size, GEOPORTAL_FUELS.length);
  assert.equal(new Set(GEOPORTAL_FUELS.map((f) => f.key)).size, GEOPORTAL_FUELS.length);
  assert.deepEqual(GEOPORTAL_FUELS.filter((f) => f.core).map((f) => f.key).sort(), ['g95e5', 'gasoleoA']);
});

test('la búsqueda pide toda España con un carburante, como la web del Geoportal', () => {
  const b = searchBody(4);
  assert.equal(b.idProducto, '4');
  assert.equal(b.tipoEstacion, 'EESS');
  assert.equal(b.idProvincia, null);
  assert.equal(b.x0, null);
});

test('la provincia sale del código postal y, si está roto, del nombre', () => {
  assert.equal(idProvincia({ codPostal: '04510', provincia: 'ALMERÍA' }), '04');
  assert.equal(idProvincia({ codPostal: '51001', provincia: 'CEUTA' }), '51');
  assert.equal(idProvincia({ codPostal: 'PONTE', provincia: 'VALENCIA / VALÈNCIA' }), '46');
  assert.equal(idProvincia({ codPostal: '00000', provincia: 'BALEARS (ILLES)' }), '07');
  assert.equal(idProvincia({ codPostal: '99999', provincia: '' }), '');
  // Los nombres tal como los escribe el Geoportal (los que no se escriben igual que en la app):
  const nombres = { 'BALEARS (ILLES)': '07', 'PALMAS (LAS)': '35', 'CORUÑA (A)': '15', 'RIOJA (LA)': '26', 'ARABA/ÁLAVA': '01',
    'VALENCIA / VALÈNCIA': '46', 'SANTA CRUZ DE TENERIFE': '38', 'ALICANTE': '03', 'GIPUZKOA': '20', 'CEUTA': '51' };
  for (const [provincia, id] of Object.entries(nombres)) assert.equal(idProvincia({ codPostal: '', provincia }), id, provincia);
});

test('los precios de cada carburante se juntan por gasolinera y se convierten al formato de la app', () => {
  const c = convertGeoportal(datos(), now, opts);
  const abla = c.stations.find((s) => s.id === '10241');
  assert.deepEqual(abla.prices, { g95e5: 1.529, gasoleoA: 1.769, adblue: 0.98 });
  assert.equal(abla.brand, 'CEPSA');
  assert.equal(abla.province, 'Almería');
  assert.equal(abla.idProvincia, '04');
  assert.equal(abla.locality, 'Abla');
  assert.equal(abla.address, 'Carretera Nacional 324 Km. 268,1');
  assert.equal(abla.postalCode, '04510');
  assert.equal(abla.saleType, 'P');
  assert.equal(abla.lat, 37.14475);
  assert.equal(abla.lon, -2.772778);
  assert.equal(c.stations.find((s) => s.id === '3').prices.gasoleoA, 1.559, 'una gasolinera con un solo carburante también entra');
  assert.equal(c.stations.find((s) => s.id === '777').saleType, 'R');
});

test('lo roto se descarta y la fecha de los datos es la del último precio, nunca futura', () => {
  const c = convertGeoportal(datos(), now, opts);
  assert.ok(!c.stations.find((s) => s.id === '888'), 'precio 0: no vale');
  assert.ok(!c.stations.find((s) => s.id === '999'), 'fuera de España (0, 0)');
  const inv = c.stations.find((s) => s.id === '777');
  assert.ok(inv && inv.lat > 36 && inv.lon < 0, 'latitud y longitud intercambiadas se corrigen, como con el Ministerio');
  assert.equal(c.stations.find((s) => s.id === '555').idProvincia, '46', 'código postal roto: la provincia sale del nombre');
  assert.equal(c.fecha, '09/12/2026 09:05:00', 'la fecha 2030 de una gasolinera no cuenta');
  assert.equal(c.updatedAt, '2026-12-09T09:05:00');
  assert.equal(c.fetchedAt, '2026-12-09T12:40:00.000Z');
});

test('con muy pocas gasolineras o sin precios válidos la copia se rechaza', () => {
  assert.throws(() => convertGeoportal(datos(), now), /muy pocas/, 'con el mínimo real, 6 gasolineras no valen');
  assert.throws(() => convertGeoportal({ g95e5: [] }, now, opts), /muy pocas/);
});

/** Servidor de prueba: contesta con la muestra según el carburante pedido; `fallos` = 503 delante de cada petición. */
async function servidor({ fallos = () => false, status = 503 } = {}) {
  const pedidos = [];
  const srv = createServer((req, res) => {
    let body = '';
    req.on('data', (d) => (body += d));
    req.on('end', () => {
      const q = JSON.parse(body || '{}');
      pedidos.push({ method: req.method, url: req.url, ct: req.headers['content-type'], accept: req.headers.accept, ua: req.headers['user-agent'], conn: req.headers.connection, q });
      if (fallos(pedidos.length, q)) { res.statusCode = status; res.end('<h1>503</h1>'); return; }
      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify(sample[q.idProducto] ?? { estaciones: [] }));
    });
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  return { srv, pedidos, url: `http://127.0.0.1:${srv.address().port}/rest` };
}
const fuels = [{ id: 4, key: 'gasoleoA', core: true }, { id: 1, key: 'g95e5', core: true }, { id: 26, key: 'adblue' }, { id: 25, key: 'gasolina95E85' }];
const sinEspera = { sleep: async () => {}, now: () => now, minStations: 1, fuels };

test('el lector pide cada carburante por POST, se identifica y devuelve la copia', async () => {
  const { srv, pedidos, url } = await servidor();
  try {
    const c = await createGeoportalLoader({ url, ...sinEspera })();
    assert.equal(c.via, 'geoportal');
    assert.equal(c.stations.find((s) => s.id === '10241').prices.adblue, 0.98);
    assert.deepEqual(pedidos.map((p) => p.q.idProducto).sort(), ['1', '25', '26', '4']);
    assert.ok(pedidos.every((p) => p.method === 'POST' && p.url === '/rest/busquedaEstaciones' && /json/.test(p.ct) && /json/.test(p.accept)));
    assert.ok(pedidos.every((p) => /treboles-app/.test(p.ua)), 'dice quién es');
    assert.ok(pedidos.every((p) => p.conn === 'close'), 'conexión nueva en cada petición: reutilizarla la deja pegada a un nodo caído del Geoportal');
  } finally { srv.close(); }
});

test('los 503 intermitentes se reintentan y salen bien', async () => {
  const { srv, pedidos, url } = await servidor({ fallos: (n) => n % 2 === 1 }); // falla una de cada dos peticiones
  const esperas = [];
  try {
    const c = await createGeoportalLoader({ url, ...sinEspera, sleep: async (ms) => esperas.push(ms), retryDelayMs: 4000 })();
    assert.equal(c.stations.length, 5);
    assert.ok(pedidos.length > 4 && esperas.length > 0 && esperas.every((ms) => ms === 4000));
  } finally { srv.close(); }
});

test('si un carburante imprescindible no responde, no hay copia; si es uno raro, se sigue sin él', async () => {
  let s = await servidor({ fallos: () => true });
  try {
    await assert.rejects(createGeoportalLoader({ url: s.url, ...sinEspera, attempts: 3 })(), /Geoportal: .*503.*\((gasoleoA|g95e5)\)/);
    await new Promise((r) => setTimeout(r, 50)); // deja acabar al otro imprescindible
    assert.equal(s.pedidos.length, 6, 'tres intentos por cada imprescindible y nada más (ni el resto de carburantes)');
  } finally { s.srv.close(); }
  s = await servidor({ fallos: (n, q) => q.idProducto === '26' });
  const avisos = [];
  try {
    const c = await createGeoportalLoader({ url: s.url, ...sinEspera, attempts: 2, logger: { warn: (m) => avisos.push(m) } })();
    assert.equal(c.stations.find((x) => x.id === '10241').prices.adblue, undefined);
    assert.equal(c.stations.find((x) => x.id === '10241').prices.gasoleoA, 1.769);
    assert.match(avisos[0], /sin 1 carburante.*adblue/);
  } finally { s.srv.close(); }
});

test('lo ya descargado se aprovecha si la vuelta falla a medias, y tras una copia completa se pide todo de nuevo', async () => {
  let fallar = true; // el gasóleo A no responde en la primera vuelta
  const { srv, pedidos, url } = await servidor({ fallos: (n, q) => fallar && q.idProducto === '4' });
  try {
    const carga = createGeoportalLoader({ url, ...sinEspera, attempts: 2 });
    await assert.rejects(carga(), /gasoleoA/);
    const g95 = pedidos.filter((p) => p.q.idProducto === '1').length;
    assert.equal(g95, 1, 'la gasolina 95 sí se descargó');
    fallar = false;
    const c = await carga();
    assert.equal(c.stations.length, 5);
    assert.equal(pedidos.filter((p) => p.q.idProducto === '1').length, 1, 'la gasolina 95 de antes se reutiliza, no se vuelve a pedir');
    const antes = pedidos.length;
    await carga();
    assert.equal(pedidos.length - antes, fuels.length, 'después de una copia completa se pide todo de nuevo');
  } finally { srv.close(); }
});

test('lo guardado caduca y lo que se guarda es solo lo que se usa', async () => {
  let t = Date.parse('2026-12-09T12:40:00Z');
  let fallar = true;
  const { srv, pedidos, url } = await servidor({ fallos: (n, q) => fallar && q.idProducto === '4' });
  try {
    const carga = createGeoportalLoader({ url, ...sinEspera, attempts: 1, keepMs: 600000, now: () => new Date(t) });
    await assert.rejects(carga(), /gasoleoA/);
    fallar = false; t += 20 * 60 * 1000; // pasan 20 min: lo guardado ya no vale
    await carga();
    assert.equal(pedidos.filter((p) => p.q.idProducto === '1').length, 2, 'la gasolina 95 caducó y se pidió otra vez');
  } finally { srv.close(); }
});

test('un 403 o un 429 (protección o límite) no se reintenta ni se rodea', async () => {
  for (const status of [403, 429]) {
    const { srv, pedidos, url } = await servidor({ fallos: () => true, status });
    try {
      await assert.rejects(createGeoportalLoader({ url, ...sinEspera, attempts: 6 })(), new RegExp(String(status)));
      assert.ok(pedidos.length <= 2, `con ${status} no se insiste (${pedidos.length} peticiones)`);
    } finally { srv.close(); }
  }
});

test('una respuesta que no es lo esperado se rechaza', async () => {
  const srv = createServer((req, res) => { res.setHeader('content-type', 'application/json'); res.end('{"errors":"error.generico"}'); });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  try {
    await assert.rejects(createGeoportalLoader({ url: `http://127.0.0.1:${srv.address().port}/rest`, ...sinEspera, attempts: 1 })(), /Formato inesperado/);
  } finally { srv.close(); }
});

test('la reserva sigue un orden: copia reciente de GitHub, luego el Geoportal, luego una copia vieja', async () => {
  const ahora = () => Date.parse('2026-12-09T12:00:00Z');
  const llamadas = [];
  const copia = (fetchedAt) => async () => { llamadas.push('github'); return { fetchedAt, via: 'github' }; };
  const geoportal = async () => { llamadas.push('geoportal'); return { fetchedAt: '2026-12-09T11:50:00.000Z', via: 'geoportal' }; };
  const mala = async () => { throw new Error('caída'); };
  const geoMala = async () => { throw new Error('Geoportal: 503'); };

  // Copia de hace menos de 3 h: se usa y al Geoportal ni se le pregunta.
  let r = await byPriority({ copia: copia('2026-12-09T10:00:00.000Z'), geoportal, now: ahora })();
  assert.equal(r.via, 'github');
  assert.deepEqual(llamadas, ['github']);

  // Copia más vieja: el Geoportal tiene los precios de ahora.
  r = await byPriority({ copia: copia('2026-12-09T08:00:00.000Z'), geoportal, now: ahora })();
  assert.equal(r.via, 'geoportal');

  // Sin copia (todavía no existe, o falla): el Geoportal.
  assert.equal((await byPriority({ copia: mala, geoportal, now: ahora })()).via, 'geoportal');
  assert.equal((await byPriority({ copia: null, geoportal, now: ahora })()).via, 'geoportal');

  // Copia vieja y Geoportal caído: mejor la copia vieja que nada.
  assert.equal((await byPriority({ copia: copia('2026-12-01T10:00:00.000Z'), geoportal: geoMala, now: ahora })()).via, 'github');

  // Nada responde: falla diciendo el motivo de cada una.
  await assert.rejects(byPriority({ copia: mala, geoportal: geoMala, now: ahora })(), /copia: caída · Geoportal: 503/);
  await assert.rejects(byPriority({ now: ahora })(), /ninguna reserva/);
});

test('la app dice de dónde vienen los precios', () => {
  assert.deepEqual(fuentePrecios(null), { stale: false, fuente: '' });
  assert.match(fuentePrecios({ stale: false }).fuente, /Ministerio.*oficial/);
  assert.match(fuentePrecios({ demo: true }).fuente, /inventados/);
  assert.equal(fuentePrecios({ stale: true, backupVia: 'geoportal' }).stale, true);
  assert.match(fuentePrecios({ stale: true, backupVia: 'geoportal' }).fuente, /Geoportal de Gasolineras del Ministerio/);
  assert.match(fuentePrecios({ stale: true, backupVia: 'github' }).fuente, /copia buena del Ministerio/);
  assert.match(fuentePrecios({ stale: true, backupVia: null }).fuente, /descarga buena del Ministerio/);
  assert.ok(!/Geoportal/.test(fuentePrecios({ stale: false }).fuente), 'con el Ministerio funcionando no sale el Geoportal');
});

test('el almacén dice de dónde vienen los precios de reserva', async () => {
  const c = { ...convertGeoportal(datos(), now, opts), via: 'geoportal' };
  const store = new StationStore({ load: async () => { throw new Error('503'); }, loadBackup: async () => c, refreshMs: 0, logger: quiet });
  await store.init();
  const s = store.status();
  assert.equal(s.stale, true);
  assert.equal(s.usingBackup, true);
  assert.equal(s.backupVia, 'geoportal');
});
