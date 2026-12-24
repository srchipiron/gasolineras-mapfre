// Revisión de velocidad (1.56.2): que no vuelvan los saltos de pantalla ni las cargas de más al arrancar.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const leer = (f) => readFileSync(new URL(`../public/${f}`, import.meta.url), 'utf8');
const index = leer('index.html');
const css = leer('css/app.css');

test('«Te aconsejo» tiene su hueco desde el principio (el mapa no salta al llegar los precios)', () => {
  assert.match(index, /<div id="best-strip" class="best-strip"><div class="best-strip-btn esqueleto" aria-hidden="true">/);
  assert.doesNotMatch(index, /id="best-strip"[^>]*hidden/);
});

test('la línea de tréboles de arriba guarda su sitio antes de que arranque la app', () => {
  assert.doesNotMatch(css, /\.boost:empty \{ display: none; \}/);
  assert.match(css, /\.boost:empty \{ visibility: hidden; min-height:/);
});

test('«Buscando gasolineras…» va donde luego sale «Te aconsejo», no en la lista (no baja empujado)', () => {
  const app = leer('js/app.js');
  assert.match(app, /\$\('#summary'\)\.innerHTML = html`<p class="empty" role="status">Buscando gasolineras…<\/p>`;\s*\$\('#results'\)\.innerHTML = '';/);
});

test('el QR y el código de barras solo se cargan al abrir el carnet; las teselas, con la conexión ya abierta', () => {
  assert.doesNotMatch(index, /qrcode\.js|JsBarcode/);
  const carnet = leer('js/views/card.js');
  assert.match(carnet, /'\/vendor\/qrcode\/qrcode\.js', '\/vendor\/jsbarcode\/JsBarcode\.all\.min\.js'/);
  assert.match(carnet, /await cargarLibsCarnet\(\)/);
  // Siguen en la copia sin conexión del service worker.
  const sw = leer('sw.js');
  assert.match(sw, /'\/vendor\/qrcode\/qrcode\.js'/);
  assert.match(sw, /'\/vendor\/jsbarcode\/JsBarcode\.all\.min\.js'/);
  assert.match(index, /<link rel="preconnect" href="https:\/\/tile\.openstreetmap\.org" crossorigin>/);
});

test('mientras carga la lista, el pie de página queda fuera de la pantalla (no salta)', () => {
  assert.match(css, /section\.tab\[data-tab="results"\] \{ min-height: 100dvh; \}/);
});
