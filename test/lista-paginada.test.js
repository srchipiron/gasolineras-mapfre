// La lista de «Cerca» y de la ruta se pinta en tandas con «Ver más» y Ajustes
// pliega el historial de novedades y la actualización a mano de las adheridas.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const app = readFileSync(new URL('../public/js/app.js', import.meta.url), 'utf8');
const ajustes = readFileSync(new URL('../public/js/views/settings.js', import.meta.url), 'utf8');

test('la lista de resultados se pinta en tandas, con «Ver más»', () => {
  const n = Number(app.match(/const PAGINA_LISTA = (\d+)/)?.[1]);
  assert.ok(n >= 10 && n <= 50, `tanda de ${n}`);
  assert.match(app, /data-more/);
  assert.doesNotMatch(app, /bindOpeners\(\$\('#(route-)?results'\)/, 'renderList ya engancha las filas');
});

test('Ajustes pliega las novedades antiguas y la actualización a mano', () => {
  assert.match(ajustes, /NOVEDADES_A_LA_VISTA = \d/);
  assert.match(ajustes, /<details class="manual" id="actualizar-a-mano"/);
});
