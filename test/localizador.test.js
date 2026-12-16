import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdtempSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import {
  credencialesEnCodigo, scriptsPropios, credencialesDeLaPagina, descargarLocalizador, motivoParaNoPublicar,
  PAGINA, SERVICIO, MINIMO_ESTACIONES,
} from '../server/localizador.js';
import { createRemoteOfficialSource, createNewestOfficialSource } from '../server/adheridas.js';
import { revisarFechas } from '../scripts/avisos.mjs';

const muestra = readFileSync(new URL('./fixtures/localizador-sample.json', import.meta.url), 'utf8');
const resp = (body, status = 200) => ({ ok: status < 400, status, text: async () => body, json: async () => JSON.parse(body) });

test('lee el usuario y la contraseña del código de la página', () => {
  assert.deepEqual(credencialesEnCodigo('var a=1;let username="u1",x;const password=\'p-2\';'), { usuario: 'u1', clave: 'p-2' });
  assert.equal(credencialesEnCodigo('var nada=1;'), null);
});

test('solo mira los scripts del propio sitio', () => {
  const html = '<script src="https://cdn.cookielaw.org/x.js"></script><script id="a" src="/inc/js/app.js?ver=1&amp;b=2"></script>';
  assert.deepEqual(scriptsPropios(html), ['https://www.mapfretecuidamos.com/inc/js/app.js?ver=1&b=2']);
});

test('busca las credenciales en los scripts y descarga con autenticación básica', async () => {
  const pedidas = [];
  const fetchFn = async (url, init = {}) => {
    pedidas.push({ url, init });
    if (url === PAGINA) return resp('<script src="/a.js"></script><script src="/b.js"></script>');
    if (url.endsWith('/a.js')) return resp('sin nada');
    if (url.endsWith('/b.js')) return resp('username="usu";password="cla";');
    if (url === SERVICIO) return resp(muestra);
    return resp('', 404);
  };
  const cred = await credencialesDeLaPagina({ fetchFn });
  assert.deepEqual(cred, { usuario: 'usu', clave: 'cla' });
  const data = await descargarLocalizador({ ...cred, fetchFn });
  assert.ok(data.message.contenido.length > 0);
  const post = pedidas.find((p) => p.url === SERVICIO);
  assert.equal(post.init.method, 'POST');
  assert.equal(post.init.headers.authorization, `Basic ${Buffer.from('usu:cla').toString('base64')}`);
  assert.equal(JSON.parse(post.init.body).collaboratorType, '3,4');
});

test('si la respuesta no trae gasolineras, falla en vez de devolver una lista vacía', async () => {
  await assert.rejects(descargarLocalizador({ usuario: 'a', clave: 'b', fetchFn: async () => resp('{"message":{}}') }), /no ha devuelto/);
  await assert.rejects(descargarLocalizador({ usuario: 'a', clave: 'b', fetchFn: async () => resp('', 401) }), /401/);
});

test('no se publica una lista a medias', () => {
  assert.match(motivoParaNoPublicar(12, 3300), /solo 12/);
  assert.equal(motivoParaNoPublicar(2000), null, 'si MAPFRE quita muchas, se quitan: manda el localizador');
  assert.equal(motivoParaNoPublicar(MINIMO_ESTACIONES), null);
});

test('el importador no guarda una descarga rota (casi vacía)', () => {
  const dir = mkdtempSync(join(tmpdir(), 'adheridas-'));
  writeFileSync(join(dir, 'mapa.json'), muestra);
  writeFileSync(join(dir, 'estaciones.json'), JSON.stringify({ stations: [{ id: '1', brand: 'GALP', address: 'C/ PRINCESA 3', lat: 40.42365, lon: -3.7119, idProvincia: '28' }] }));
  const r = spawnSync(process.execPath, [
    'scripts/importar-adheridas.mjs', '--reemplazar', '--toda-espana', '--datos', join(dir, 'estaciones.json'),
    '--salida', join(dir, 'salida.json'), '--comprobar-con', 'config/adheridas.json', join(dir, 'mapa.json'),
  ], { encoding: 'utf8' });
  assert.equal(r.status, 2, r.stderr + r.stdout);
  assert.match(r.stderr, /No guardo la lista/);
  assert.equal(existsSync(join(dir, 'salida.json')), false);
});

// Nueva: 1..1005. Anterior: 4..1013. Nuevas: 1, 2 y 3. Quitadas: 1006..1013 (8).
test('el importador guarda una descarga buena y cuenta los cambios frente a la anterior', () => {
  const dir = mkdtempSync(join(tmpdir(), 'adheridas-'));
  const lista = (n, desde = 0) => ({
    updatedAt: '2026-12-16', provinces: ['28'],
    stations: Object.fromEntries(Array.from({ length: n }, (_, i) => [String(desde + i + 1), { tipo: 'colaboradora', nombre: `E${desde + i + 1}` }])),
  });
  writeFileSync(join(dir, 'nueva.json'), JSON.stringify(lista(MINIMO_ESTACIONES + 5)));
  writeFileSync(join(dir, 'anterior.json'), JSON.stringify(lista(MINIMO_ESTACIONES + 10, 3)));
  writeFileSync(join(dir, 'estaciones.json'), JSON.stringify({ stations: [] }));
  const r = spawnSync(process.execPath, [
    'scripts/importar-adheridas.mjs', '--reemplazar', '--datos', join(dir, 'estaciones.json'),
    '--salida', join(dir, 'salida.json'), '--comprobar-con', join(dir, 'anterior.json'), join(dir, 'nueva.json'),
  ], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr + r.stdout);
  assert.match(r.stdout, /Cambios frente a la lista anterior: 3 nuevas, 8 quitadas/);
  assert.equal(existsSync(join(dir, 'salida.json')), true);
});

test('el servidor usa la lista diaria si es más nueva, y la última buena si falla', async () => {
  let t = 0;
  let respuesta = resp(JSON.stringify({ updatedAt: '2026-12-15', provinces: ['28'], stations: { 9: { tipo: 'repsol', nombre: 'R' } } }));
  const remota = createRemoteOfficialSource({ fetchFn: async () => respuesta, now: () => t, refreshMs: 1000, logger: {} });
  const local = { get: async () => ({ updatedAt: '2026-11-19', provinces: [], stations: { 1: { tipo: 'colaboradora', nombre: 'L' } } }) };
  const fuente = createNewestOfficialSource([local, remota]);
  assert.equal((await fuente.get()).updatedAt, '2026-12-15');
  respuesta = resp('', 500);
  t = 5000;
  assert.equal((await fuente.get()).updatedAt, '2026-12-15', 'si falla, sigue la última buena');
  // Tras un fallo se reintenta pronto (retryMs), no a la hora
  let pedidas = 0;
  const arranque = createRemoteOfficialSource({ fetchFn: async () => { pedidas++; return pedidas === 1 ? resp('', 404) : resp(JSON.stringify({ updatedAt: '2026-12-15', stations: { 9: {} } })); }, now: () => t, refreshMs: 60000, retryMs: 300, logger: {} });
  t = 10000;
  assert.equal(await arranque.get(), null);
  t = 10200;
  assert.equal(await arranque.get(), null, 'aún no toca reintentar');
  t = 10400;
  assert.equal((await arranque.get()).updatedAt, '2026-12-15');
  const vieja = createNewestOfficialSource([local, { get: async () => ({ updatedAt: '2026-10-01', stations: { 2: {} } }) }]);
  assert.equal((await vieja.get()).updatedAt, '2026-11-19');
});

test('avisos: la descarga diaria parada y la lista vieja', () => {
  const adheridas = { updatedAt: '2026-11-19' };
  assert.deepEqual(revisarFechas({ adheridas, diaria: { updatedAt: '2026-12-14' }, hoy: '2026-12-15', program: {} }), []);
  const parada = revisarFechas({ adheridas, diaria: { updatedAt: '2026-12-10' }, hoy: '2026-12-15', program: {} });
  assert.match(parada.join(' '), /lleva 5 días sin funcionar/);
  const sinDiaria = revisarFechas({ adheridas, hoy: '2027-01-20', program: {} });
  assert.match(sinDiaria.join(' '), /más de 50 días/);
});
