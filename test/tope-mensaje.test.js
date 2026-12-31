// En «Más tréboles», con el tope gastado, la tarjeta decía «Ninguna abierta da tréboles por aquí», que no es verdad
// (visto el 30/12). Se carga public/js/render.js tal cual.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const origen = new URL('../public/js/render.js', import.meta.url);
const codigo = readFileSync(origen, 'utf8').replace(/from '(\/shared\/|\.\/)([^']+)'/g,
  (_, base, fichero) => `from '${new URL(base === './' ? `./${fichero}` : `../../shared/${fichero}`, origen).href}'`);
const { recommendHtml } = await import(`data:text/javascript,${encodeURIComponent(codigo)}`);

const mejor = { station: { id: '1', brand: 'Alcampo', address: 'Calle A', locality: 'Madrid', lat: 40, lon: -3, distanceKm: 2 }, treboles: 0, mapfre: false, price: 1.4, pumpCost: 57, open: true };
const tarjeta = (capLeft) => String(recommendHtml({ company: true, best: mejor, nearest: mejor }, { litres: 40, capLeft }));

test('con el tope gastado, dice que has llegado al tope', () => {
  const t = tarjeta(0);
  assert.match(t, /has llegado al tope/);
  assert.doesNotMatch(t, /Ninguna abierta da tréboles/);
});

test('sin gastar el tope y sin ninguna que dé, el mensaje de siempre', () => {
  assert.match(tarjeta(100), /Ninguna abierta da tréboles/);
});
