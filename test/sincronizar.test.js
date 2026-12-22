// Sincronizar entre dispositivos (shared/sincronizar.js): códigos, cifrado, mezcla y una vuelta completa contra un
// servidor de mentira que solo guarda lo que le llega (como Supabase).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  nuevoCodigo, normalizarCodigo, derivar, cifrar, descifrar, mezclar, proyectar, huella, sincronizarUnaVez, crearServidor,
  AJUSTES_DEL_DISPOSITIVO,
} from '../shared/sincronizar.js';

const AJUSTES = 'gm.settings.v1';

function servidorDeMentira() {
  const guardado = new Map();
  return {
    guardado,
    async leer(id) { return guardado.get(id) ?? null; },
    async guardar(id, blob) { guardado.set(id, blob); return new Date().toISOString(); },
  };
}

test('los códigos son de 16 símbolos sin letras que se confundan, y se aceptan escritos de cualquier manera', () => {
  const c = nuevoCodigo();
  assert.match(c, /^[2-9A-HJKMNP-Z]{4}(-[2-9A-HJKMNP-Z]{4}){3}$/);
  assert.notEqual(nuevoCodigo(), c, 'cada código es distinto');
  assert.equal(normalizarCodigo(c.toLowerCase().replace(/-/g, ' ')), c);
  assert.equal(normalizarCodigo(` ${c} `), c);
  assert.equal(normalizarCodigo('AAAA-BBBB-CCCC'), null, 'corto');
  assert.equal(normalizarCodigo('AAAA-BBBB-CCCC-DDD0'), null, 'el 0 no existe (se confunde con la O)');
  assert.equal(normalizarCodigo(null), null);
});

test('el id del servidor y la clave salen del código; el id no deja adivinar el código', async () => {
  const a = await derivar('K7QM-2XRA-9TPB-HC4N');
  const b = await derivar('K7QM-2XRA-9TPB-HC4N');
  const c = await derivar('K7QM-2XRA-9TPB-HC4P');
  assert.match(a.id, /^[0-9a-f]{64}$/, 'formato que acepta la base de datos');
  assert.equal(a.id, b.id, 'el mismo código da el mismo id en el móvil y en el PC');
  assert.notEqual(a.id, c.id);
  assert.ok(!a.id.includes('K7QM'));
});

test('lo cifrado solo se lee con la clave de su código', async () => {
  const { clave } = await derivar('K7QM-2XRA-9TPB-HC4N');
  const otra = (await derivar('K7QM-2XRA-9TPB-HC4P')).clave;
  const datos = { favoritas: [{ id: '9462', brand: 'CEPSA' }], ñ: 'acentos y €' };
  const blob = await cifrar(datos, clave);
  assert.ok(!blob.includes('CEPSA'), 'en el servidor no se ve nada');
  assert.deepEqual(await descifrar(blob, clave), datos);
  await assert.rejects(descifrar(blob, otra));
  assert.notEqual(await cifrar(datos, clave), blob, 'cada vez cifra distinto (iv nuevo)');
});

test('se cifran bien datos grandes (lista oficial importada, tracks)', async () => {
  const { clave } = await derivar('K7QM-2XRA-9TPB-HC4N');
  const grande = { stations: Object.fromEntries(Array.from({ length: 4000 }, (_, i) => [String(i), { kind: 'colaboradora', name: `Gasolinera ${i}` }])) };
  assert.deepEqual(await descifrar(await cifrar(grande, clave), clave), grande);
});

test('de cada dato gana el cambiado más tarde; lo que solo está en un lado se queda', () => {
  const local = { data: { fav: ['a'], log: [1], notas: { x: 1 } }, ts: { fav: 200, log: 100, notas: 50 } };
  const remoto = { data: { fav: ['b'], log: [1, 2], ajustes: { fuel: 'g95e5' } }, ts: { fav: 150, log: 300, ajustes: 10 } };
  const m = mezclar(local, remoto);
  assert.deepEqual(m.data, { fav: ['a'], log: [1, 2], notas: { x: 1 }, ajustes: { fuel: 'g95e5' } });
  assert.deepEqual(m.traer.sort(), ['ajustes', 'log']);
  assert.equal(m.subir, true, 'el servidor no tiene las favoritas nuevas ni las notas');
});

test('si todo está igual, ni se trae ni se sube nada', () => {
  const lado = { data: { fav: ['a'] }, ts: { fav: 100 } };
  const m = mezclar(lado, structuredClone(lado));
  assert.deepEqual(m.traer, []);
  assert.equal(m.subir, false);
});

test('un borrado también viaja (valor null más nuevo)', () => {
  const m = mezclar({ data: { carnet: null }, ts: { carnet: 500 } }, { data: { carnet: { number: '1' } }, ts: { carnet: 100 } });
  assert.equal(m.data.carnet, null);
  assert.equal(m.subir, true);
});

test('los ajustes de cada dispositivo (última ubicación…) no viajan ni cuentan como cambio', () => {
  const s = { fuel: 'gasoleoA', lastLocation: { lat: 1, lon: 2 }, installDismissed: true };
  const p = proyectar(AJUSTES, s, AJUSTES);
  for (const k of AJUSTES_DEL_DISPOSITIVO) assert.ok(!(k in p));
  assert.equal(p.fuel, 'gasoleoA');
  assert.equal(huella(p), huella(proyectar(AJUSTES, { ...s, lastLocation: { lat: 9, lon: 9 } }, AJUSTES)), 'buscar en otro sitio no cambia nada');
  assert.notEqual(huella(p), huella(proyectar(AJUSTES, { ...s, fuel: 'g95e5' }, AJUSTES)));
  assert.deepEqual(proyectar('gm.favorites.v1', [1], AJUSTES), [1], 'el resto, tal cual');
});

test('móvil y PC con el mismo código acaban con los mismos datos', async () => {
  const servidor = servidorDeMentira();
  const codigo = nuevoCodigo();
  // El móvil crea el código y sube lo suyo.
  const movil = { data: { fav: ['9462'], log: [{ id: 'r1', litres: 40 }] }, ts: { fav: 1000, log: 1000 } };
  const r1 = await sincronizarUnaVez({ codigo, local: movil, servidor });
  assert.equal(r1.subido, true);
  assert.equal(servidor.guardado.size, 1);
  // El PC se une: lo suyo cuenta como viejo (hora 1), así que se trae lo del móvil.
  const pc = { data: { fav: [], ajustes: { fuel: 'g95e5' } }, ts: { fav: 1, ajustes: 1 } };
  const r2 = await sincronizarUnaVez({ codigo, local: pc, servidor });
  assert.deepEqual(r2.traer.sort(), ['fav', 'log']);
  assert.deepEqual(r2.data.fav, ['9462']);
  assert.equal(r2.subido, true, 'los ajustes del PC no estaban guardados: se suben');
  // En el PC se añade un repostaje; el móvil lo recibe.
  const pcDespues = { data: { ...r2.data, log: [...r2.data.log, { id: 'r2', litres: 30 }] }, ts: { ...r2.ts, log: 2000 } };
  await sincronizarUnaVez({ codigo, local: pcDespues, servidor });
  const r3 = await sincronizarUnaVez({ codigo, local: { data: r1.data, ts: r1.ts }, servidor });
  assert.ok(r3.traer.includes('log'));
  assert.equal(r3.data.log.length, 2);
  assert.deepEqual(r3.data.ajustes, { fuel: 'g95e5' });
});

test('con un código que no es el suyo no se pueden leer los datos de otro', async () => {
  const servidor = servidorDeMentira();
  const codigo = 'K7QM-2XRA-9TPB-HC4N';
  await sincronizarUnaVez({ codigo, local: { data: { fav: ['a'] }, ts: { fav: 1 } }, servidor });
  const { id } = await derivar(codigo);
  const ajeno = { ...servidor, async leer() { return servidor.guardado.get(id); } }; // como si el id coincidiera
  await assert.rejects(sincronizarUnaVez({ codigo: 'K7QM-2XRA-9TPB-HC4P', local: { data: {}, ts: {} }, servidor: ajeno }), /No se pueden leer/);
});

test('el cliente de Supabase llama a las dos funciones con la clave pública y entiende sus respuestas', async () => {
  const llamadas = [];
  const fetchFn = async (url, opts) => {
    llamadas.push({ url, opts });
    const body = url.endsWith('/sync_get') ? [{ blob: 'XYZ', updated_at: 'ayer' }] : '2026-12-14T09:00:00Z';
    return { ok: true, status: 200, json: async () => body };
  };
  const s = crearServidor({ url: 'https://x.supabase.co/rest/v1/rpc', apiKey: 'sb_publishable_x', fetchFn });
  assert.equal(await s.leer('a'.repeat(64)), 'XYZ');
  await s.guardar('a'.repeat(64), 'BLOB');
  assert.equal(llamadas[0].url, 'https://x.supabase.co/rest/v1/rpc/sync_get');
  assert.equal(llamadas[0].opts.headers.apikey, 'sb_publishable_x');
  assert.deepEqual(JSON.parse(llamadas[1].opts.body), { p_id: 'a'.repeat(64), p_blob: 'BLOB' });
  const vacio = crearServidor({ fetchFn: async () => ({ ok: true, json: async () => [] }) });
  assert.equal(await vacio.leer('a'.repeat(64)), null, 'código nuevo: nada guardado');
  const roto = crearServidor({ fetchFn: async () => ({ ok: false, status: 503 }) });
  await assert.rejects(roto.leer('a'.repeat(64)), /503/);
});

test('un carnet vacío que nunca se había sincronizado (fecha 0) no borra el del otro dispositivo', () => {
  const pc = { data: { 'gm.card.v1': null }, ts: { 'gm.card.v1': 0 } };
  const movil = { data: { 'gm.card.v1': { number: '1' } }, ts: { 'gm.card.v1': 1700 } };
  // El PC sube primero (sin carnet) y luego llega el móvil: gana el carnet.
  const tras = mezclar(pc, null);
  const m = mezclar(movil, { data: tras.data, ts: tras.ts });
  assert.deepEqual(m.data['gm.card.v1'], { number: '1' });
  assert.equal(m.subir, true);
  // Al revés: el móvil ya lo subió y el PC lo recibe.
  const alPc = mezclar(pc, { data: movil.data, ts: movil.ts });
  assert.deepEqual(alPc.traer, ['gm.card.v1']);
});

// ---- Auditoría 22/12: los repostajes de dos dispositivos se juntan, no se pisan ----
import { UNIONES } from '../shared/sincronizar.js';
import { readFileSync } from 'node:fs';

test('las listas que se juntan son las de la app (repostajes y sus borrados)', () => {
  const store = readFileSync(new URL('../public/js/store.js', import.meta.url), 'utf8');
  assert.deepEqual(UNIONES, {
    'gm.log.v1': 'gm.log.borrados.v1',
    'gm.favorites.v1': 'gm.favorites.borrados.v1',
    'gm.tracks.v1': 'gm.tracks.borrados.v1',
  });
  for (const v of ['gm.log.v1', 'gm.log.borrados.v1', 'gm.favorites.v1', 'gm.favorites.borrados.v1', 'gm.tracks.v1', 'gm.tracks.borrados.v1']) {
    assert.ok(store.includes(`'${v}'`), v);
  }
});

test('repostajes apuntados en el móvil y en el PC antes de sincronizar: se quedan los dos', () => {
  const A = { id: 'a', date: '2026-12-20', litres: 40 };
  const B = { id: 'b', date: '2026-12-21', litres: 30 };
  const comun = { id: 'c', date: '2026-12-01', litres: 50 };
  const movil = { data: { 'gm.log.v1': [A, comun] }, ts: { 'gm.log.v1': 100 } };
  const pc = { data: { 'gm.log.v1': [B, comun] }, ts: { 'gm.log.v1': 200 } };
  const m = mezclar(movil, pc, { uniones: UNIONES });
  assert.deepEqual(m.data['gm.log.v1'].map((e) => e.id), ['b', 'a', 'c']);
  assert.ok(m.traer.includes('gm.log.v1'));
  assert.equal(m.subir, true);
});

test('lo borrado en un dispositivo no vuelve desde el otro', () => {
  const A = { id: 'a', date: '2026-12-20' };
  const B = { id: 'b', date: '2026-12-21' };
  const movil = { data: { 'gm.log.v1': [B], 'gm.log.borrados.v1': ['a'] }, ts: { 'gm.log.v1': 300, 'gm.log.borrados.v1': 300 } };
  const pc = { data: { 'gm.log.v1': [A] }, ts: { 'gm.log.v1': 200 } };
  const m = mezclar(movil, pc, { uniones: UNIONES });
  assert.deepEqual(m.data['gm.log.v1'].map((e) => e.id), ['b']);
  assert.deepEqual(m.data['gm.log.borrados.v1'], ['a']);
});

test('el mismo repostaje cambiado (confirmado) gana la versión más reciente; si todo es igual, nada que hacer', () => {
  const viejo = { id: 'a', date: '2026-12-20', confirmed: undefined };
  const nuevo = { id: 'a', date: '2026-12-20', confirmed: true };
  const m = mezclar({ data: { 'gm.log.v1': [nuevo] }, ts: { 'gm.log.v1': 500 } }, { data: { 'gm.log.v1': [viejo] }, ts: { 'gm.log.v1': 100 } }, { uniones: UNIONES });
  assert.equal(m.data['gm.log.v1'][0].confirmed, true);
  const igual = { data: { 'gm.log.v1': [nuevo] }, ts: { 'gm.log.v1': 500 } };
  const n = mezclar(igual, structuredClone(igual), { uniones: UNIONES });
  assert.deepEqual(n.traer, []);
  assert.equal(n.subir, false);
});


test('favoritas añadidas en el móvil y en el PC: se quedan todas, en el orden del más reciente', () => {
  const movil = { data: { 'gm.favorites.v1': [{ id: 'a', at: 1 }, { id: 'b', at: 2 }] }, ts: { 'gm.favorites.v1': 100 } };
  const pc = { data: { 'gm.favorites.v1': [{ id: 'a', at: 1 }, { id: 'c', at: 3 }] }, ts: { 'gm.favorites.v1': 200 } };
  const m = mezclar(movil, pc, { uniones: UNIONES });
  assert.deepEqual(m.data['gm.favorites.v1'].map((f) => f.id), ['a', 'c', 'b']);
});

test('una favorita quitada en un dispositivo no vuelve; si la vuelves a añadir después, sí se queda', () => {
  const quitada = { data: { 'gm.favorites.v1': [], 'gm.favorites.borrados.v1': [{ id: 'a', at: 500 }] }, ts: { 'gm.favorites.v1': 500, 'gm.favorites.borrados.v1': 500 } };
  const otro = { data: { 'gm.favorites.v1': [{ id: 'a', at: 100 }] }, ts: { 'gm.favorites.v1': 100 } };
  assert.deepEqual(mezclar(quitada, otro, { uniones: UNIONES }).data['gm.favorites.v1'], []);
  const vuelta = { data: { 'gm.favorites.v1': [{ id: 'a', at: 900 }] }, ts: { 'gm.favorites.v1': 900 } };
  const m = mezclar(vuelta, quitada, { uniones: UNIONES });
  assert.deepEqual(m.data['gm.favorites.v1'].map((f) => f.id), ['a']);
  assert.deepEqual(m.data['gm.favorites.borrados.v1'], [{ id: 'a', at: 500 }]);
});

test('los borrados antiguos (solo el id) siguen valiendo para siempre', () => {
  const a = { data: { 'gm.log.v1': [], 'gm.log.borrados.v1': ['x'] }, ts: { 'gm.log.v1': 10 } };
  const b = { data: { 'gm.log.v1': [{ id: 'x', date: '2026-12-01', at: 99999 }] }, ts: { 'gm.log.v1': 5 } };
  const m = mezclar(a, b, { uniones: UNIONES });
  assert.deepEqual(m.data['gm.log.v1'], []);
  assert.deepEqual(m.data['gm.log.borrados.v1'], ['x']);
});
