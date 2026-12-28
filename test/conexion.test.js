import { test } from 'node:test';
import assert from 'node:assert/strict';
import { avisoGuardados, tituloEspera, toastSinRespuesta, notaEspera } from '../shared/conexion.js';

test('sin cobertura no se culpa al servidor', () => {
  assert.match(avisoGuardados(false), /Sin cobertura/);
  assert.doesNotMatch(avisoGuardados(false), /servidor/);
  assert.equal(tituloEspera(false, 0), 'Sin cobertura en el móvil');
  assert.equal(tituloEspera(false, 503), 'Sin cobertura en el móvil', 'sin red manda sobre el código');
  assert.match(toastSinRespuesta(false), /Sin cobertura/);
});

test('con cobertura, los textos de siempre', () => {
  assert.match(avisoGuardados(true), /servidor se está despertando/);
  assert.match(avisoGuardados(), /servidor se está despertando/);
  assert.match(tituloEspera(true, 503), /descargando los precios del Ministerio/);
  assert.match(tituloEspera(true, 504), /despertando/);
  assert.match(tituloEspera(true, 0), /despertando/);
  assert.match(toastSinRespuesta(true), /servidor se está despertando/);
});

test('la nota pequeña no habla de «un minuto» sin cobertura', () => {
  assert.match(notaEspera(false), /cobertura/);
  assert.doesNotMatch(notaEspera(false), /minuto/);
  assert.match(notaEspera(true), /hasta un minuto/);
});

test('con la descarga fallida no dice «descargando»: dice que el Ministerio no responde', () => {
  const d = 'Sin datos de precios: fetch failed';
  assert.equal(tituloEspera(true, 503, d), 'El Ministerio no responde ahora mismo');
  assert.doesNotMatch(notaEspera(true, 503, d), /hasta un minuto/);
  assert.match(avisoGuardados(true, 503, d), /Ministerio/);
  assert.match(tituloEspera(true, 503, 'Cargando precios, inténtalo en unos segundos'), /descargando/);
  assert.match(tituloEspera(false, 503, d), /Sin cobertura/);
});

test('el servidor sigue usando el texto que la app reconoce', async () => {
  const { readFileSync } = await import('node:fs');
  assert.match(readFileSync(new URL('../server/app.js', import.meta.url), 'utf8'), /`Sin datos de precios: \$\{/);
});

test('el aviso de «Actualizar» no culpa al servidor si el fallo es del Ministerio', () => {
  assert.match(toastSinRespuesta(true, 503, 'Sin datos de precios: fetch failed'), /Ministerio no responde/);
  assert.match(toastSinRespuesta(true, 502, ''), /despertando/);
});
