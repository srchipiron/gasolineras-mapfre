import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { claveTesela, TESELA_GRADOS, TESELAS_URL } from '../shared/cerca.js';
import { configAvisos } from '../shared/avisos.js';
import { DEFAULT_PROGRAM, findRule, percentFor } from '../shared/treboles.js';

const codigo = readFileSync(new URL('../public/js/avisos-fondo.js', import.meta.url), 'utf8');
const ctx = { self: {}, Response };
vm.runInNewContext(codigo, ctx);
const AF = ctx.self.AvisosFondo;

test('usa las mismas teselas que la copia de GitHub', () => {
  assert.equal(AF.GRADOS, TESELA_GRADOS);
  for (const [lat, lon] of [[40.42, -3.7], [36.84, -2.46], [28.1, -15.4], [43.0, -8.0]]) assert.equal(AF.claveTesela(lat, lon), claveTesela(lat, lon));
  assert.ok(codigo.includes(TESELAS_URL));
});

const fav = { id: '1', brand: 'REPSOL', address: 'Calle Mayor, 3', locality: 'Madrid', lat: 40.42, lon: -3.7, target: 1.4, pcts: { '2026-12-22': 3, '2027-01-02': 6 }, pctNormal: 3 };
const tesela = (precio) => ({ [AF.claveTesela(40.42, -3.7)]: { stations: [{ id: '1', prices: { gasoleoA: precio } }] } });
const config = { fuel: 'gasoleoA', trebolValue: 1, favs: [fav] };
const dia = (y, m, d) => new Date(y, m - 1, d, 10);

test('avisa si el precio con tréboles baja del objetivo', () => {
  const r = AF.revisar(config, tesela(1.44), {}, dia(2026, 12, 22)); // 1,44 × 0,97 = 1,397
  assert.equal(r.avisos.length, 1);
  assert.equal(r.avisos[0].efectivo, 1.397);
  // Siempre el precio del surtidor; el de con tréboles, entre paréntesis (Javi, 22/12).
  assert.match(r.avisos[0].texto, /: 1,440 € \(1,397 € con tréboles\) \(tu aviso: 1,400 €\)/);
  assert.equal(AF.revisar(config, tesela(1.45), {}, dia(2026, 12, 22)).avisos.length, 0); // 1,4065
});

test('no repite el aviso al mismo precio; si sube y vuelve a bajar, avisa otra vez', () => {
  const a = AF.revisar(config, tesela(1.44), {}, dia(2026, 12, 22));
  const b = AF.revisar(config, tesela(1.44), a.hechos, dia(2026, 12, 22));
  assert.equal(b.avisos.length, 0);
  const c = AF.revisar(config, tesela(1.5), b.hechos, dia(2026, 12, 22));
  assert.deepEqual({ ...c.hechos }, {});
  assert.equal(AF.revisar(config, tesela(1.44), c.hechos, dia(2026, 12, 22)).avisos.length, 1);
});

test('usa el % del día calculado por la app (6 % del 1 al 5) y, si se acaban, el normal', () => {
  assert.equal(AF.pctDelDia(fav, '2027-01-02'), 6);
  assert.equal(AF.pctDelDia(fav, '2027-03-15'), 3);
  // 1,48 × 0,94 = 1,391: el día 2 avisa; el 22 (1,48 × 0,97 = 1,436) no.
  assert.equal(AF.revisar(config, tesela(1.48), {}, dia(2027, 1, 2)).avisos.length, 1);
  assert.equal(AF.revisar(config, tesela(1.48), {}, dia(2026, 12, 22)).avisos.length, 0);
});

test('sin precio, sin objetivo o sin tesela no avisa ni rompe', () => {
  assert.equal(AF.revisar({ ...config, fuel: 'glp' }, tesela(1.0), {}, dia(2026, 12, 22)).avisos.length, 0);
  assert.equal(AF.revisar({ ...config, favs: [{ ...fav, target: null }] }, tesela(1.0)).avisos.length, 0);
  assert.equal(AF.revisar(config, {}, {}).avisos.length, 0);
  assert.equal(AF.revisar(null, {}).avisos.length, 0);
});

test('la app calcula los % con las reglas de treboles.js (nada inventado)', () => {
  const st = { id: '1', brand: 'REPSOL', lat: 40.42, lon: -3.7 };
  const rule = findRule(st, DEFAULT_PROGRAM, { 1: 'in' }, null);
  const byId = new Map([['1', { station: st, rule }]]);
  const hoy = new Date(2026, 11, 22, 12);
  const cfg = configAvisos({ favorites: [{ ...fav, pcts: undefined }], byId, settings: { fuel: 'gasoleoA', program: DEFAULT_PROGRAM }, activo: true, hoy });
  assert.equal(cfg.favs.length, 1);
  for (const [iso, p] of Object.entries(cfg.favs[0].pcts)) {
    const [y, m, d] = iso.split('-').map(Number);
    assert.equal(p, percentFor(rule, new Date(y, m - 1, d, 12)), iso);
  }
  assert.equal(cfg.favs[0].pcts['2027-01-02'], percentFor(rule, new Date(2027, 0, 2, 12)));
  // GLP no da tréboles: todo a 0.
  const glp = configAvisos({ favorites: [fav], byId, settings: { fuel: 'glp', program: DEFAULT_PROGRAM }, hoy });
  assert.ok(Object.values(glp.favs[0].pcts).every((p) => p === 0));
  // Sin objetivo, no se vigila.
  assert.equal(configAvisos({ favorites: [{ ...fav, target: null }], byId, settings: { fuel: 'gasoleoA', program: DEFAULT_PROGRAM } }).favs.length, 0);
});

test('el service worker revisa con la caché y la copia de GitHub y guarda lo avisado', async () => {
  const guardado = new Map();
  const caches = { open: async () => ({
    match: async (u) => (guardado.has(u) ? new Response(guardado.get(u)) : undefined),
    put: async (u, r) => guardado.set(u, await r.text()),
  }) };
  guardado.set(AF.CONFIG_URL, JSON.stringify({ ...config, activo: true }));
  const pedidas = [];
  const fetch = async (u) => { pedidas.push(u); return Response.json(Object.values(tesela(1.44))[0]); };
  const mostrados = [];
  const avisos = await AF.revisarEnFondo({ caches, fetch, mostrar: async (a) => mostrados.push(a) });
  assert.equal(avisos.length, 1);
  assert.equal(mostrados.length, 1);
  assert.equal(pedidas.length, 1);
  assert.match(pedidas[0], /teselas\/\d+_-?\d+\.json$/);
  assert.ok(guardado.has(AF.HECHOS_URL));
  // Desactivado: no mira nada.
  guardado.set(AF.CONFIG_URL, JSON.stringify({ ...config, activo: false }));
  assert.equal((await AF.revisarEnFondo({ caches, fetch, mostrar: async () => {} })).length, 0);
});

test('el service worker carga los avisos y no borra su caché al actualizarse', () => {
  const sw = readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8');
  assert.match(sw, /importScripts\('\/js\/avisos-fondo\.js'\)/);
  assert.match(sw, /k !== self\.AvisosFondo\.AVISOS_CACHE/);
  assert.match(sw, /addEventListener\('periodicsync'/);
  assert.match(sw, /addEventListener\('notificationclick'/);
});

test('con «gasolina», el aviso mira la 95 o la 98, la más barata', () => {
  const t = (prices) => ({ [AF.claveTesela(40.42, -3.7)]: { stations: [{ id: '1', prices } ] } });
  const cfg = { ...config, fuel: 'gasolina' };
  assert.equal(AF.revisar(cfg, t({ g98e5: 1.44 }), {}, dia(2026, 12, 22)).avisos.length, 1, 'solo 98');
  assert.equal(AF.revisar(cfg, t({ g95e5: 1.5, g98e5: 1.44 }), {}, dia(2026, 12, 22)).avisos[0].efectivo, 1.397);
  assert.equal(AF.revisar(cfg, t({ gasoleoA: 1.3 }), {}, dia(2026, 12, 22)).avisos.length, 0, 'sin gasolina, nada');
});

test('sin tréboles, el aviso dice solo el precio del surtidor', () => {
  const sin = { ...config, favs: [{ ...fav, pcts: {}, pctNormal: 0 }] };
  const r = AF.revisar(sin, tesela(1.39), {}, dia(2026, 12, 22));
  assert.equal(r.avisos.length, 1);
  assert.match(r.avisos[0].texto, /: 1,390 € \(tu aviso: 1,400 €\)/);
  assert.doesNotMatch(r.avisos[0].texto, /tréboles/);
});
