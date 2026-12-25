// Los textos que mandan a pulsar un botón tienen que nombrarlo como se ve en pantalla.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const leer = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

test('Repostajes vacío nombra los botones como se ven en la ficha y en la pestaña', () => {
  const log = leer('public/js/views/log.js');
  const vacio = log.match(/Aún no has registrado repostajes[^<]*/)[0];
  const ficha = leer('public/js/render.js').match(/data-action="refuel">([^<]+)</)[1].trim();
  assert.ok(vacio.includes(`«${ficha}»`), `el aviso dice «${vacio}» y el botón de la ficha es «${ficha}»`);
  const citados = [...vacio.matchAll(/«([^»]+)»/g)].map((m) => m[1]);
  const botones = leer('public/index.html') + leer('public/js/render.js');
  for (const c of citados) assert.ok(botones.includes(`>${c}<`), `no hay ningún botón «${c}»`);
});
