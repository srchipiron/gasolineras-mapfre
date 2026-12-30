// La ficha de una adherida decía «Hoy te devuelve el 6 %» también con las condiciones vencidas, sin avisar de que la
// oferta está sin confirmar (visto el 30/12 con el reloj puesto en el 1/1). Se carga public/js/render.js tal cual.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DEFAULT_PROGRAM } from '../shared/treboles.js';

const origen = new URL('../public/js/render.js', import.meta.url);
const codigo = readFileSync(origen, 'utf8').replace(/from '(\/shared\/|\.\/)([^']+)'/g,
  (_, base, fichero) => `from '${new URL(base === './' ? `./${fichero}` : `../../shared/${fichero}`, origen).href}'`);
const { detailHtml } = await import(`data:text/javascript,${encodeURIComponent(codigo)}`);

const st = { id: '1', brand: 'Galp', address: 'Calle A', postalCode: '28000', locality: 'Madrid', province: 'Madrid', idProvincia: '28', lat: 40, lon: -3, schedule: 'L-D: 24H', prices: { gasoleoA: 1.5 } };
const ficha = (now, overrides = { 1: 'in' }) => String(detailHtml(st, {
  settings: { program: DEFAULT_PROGRAM, overrides, fuel: 'gasoleoA', litres: 40, descuentosMarca: {} }, official: null, favorite: false, fecha: '', now,
}));

test('con las condiciones vencidas, la ficha avisa de «Oferta sin confirmar»', () => {
  assert.match(ficha(new Date(2027, 0, 1, 12)), /Oferta sin confirmar/);
});

test('mientras están en vigor, no', () => {
  assert.doesNotMatch(ficha(new Date(2026, 11, 31, 12)), /Oferta sin confirmar/);
});

test('en una que no da tréboles no hace falta', () => {
  assert.doesNotMatch(ficha(new Date(2027, 0, 1, 12), {}), /Oferta sin confirmar/);
});
