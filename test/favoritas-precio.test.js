import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { textoObjetivo } from '../shared/objetivo.js';

test('el aviso de objetivo dice si es gracias a los tréboles', () => {
  assert.equal(textoObjetivo({ price: 1.404, effective: 1.362, target: 1.5 }), '🔔 Por debajo de tu objetivo');
  assert.equal(textoObjetivo({ price: 1.404, effective: 1.362, target: 1.38 }), '🔔 Con tréboles, por debajo de tu objetivo');
  assert.equal(textoObjetivo({ price: 1.404, effective: 1.362, target: 1.3 }), null);
  assert.equal(textoObjetivo({ price: 1.404, effective: 1.362, target: null }), null);
});

test('favoritas: el precio grande es el del surtidor, como en la lista', () => {
  const src = readFileSync(new URL('../public/js/views/favorites.js', import.meta.url), 'utf8');
  assert.match(src, /pumpPrice\(r\)/);
  assert.doesNotMatch(src, /class="eff">\$\{r \? eurL\(r\.effective\)/);
  assert.match(readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8'), /'\/shared\/objetivo\.js'/);
});
