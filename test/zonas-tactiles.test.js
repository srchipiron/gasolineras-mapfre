import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('../public/css/app.css', import.meta.url), 'utf8');

function minHeights(selector) {
  const re = new RegExp(`^${selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*\\{([^}]*)\\}`, 'gm');
  return [...css.matchAll(re)]
    .map((m) => /min-height:\s*(\d+)px/.exec(m[1]))
    .filter(Boolean)
    .map((m) => Number(m[1]));
}

test('plan de repostaje y Mis rutas: botones y hora de salida con zona táctil de al menos 40 px', () => {
  for (const sel of ['.plan-card .btn.small', '.plan-time input', '.tracks-list .btn.small']) {
    const hs = minHeights(sel);
    assert.ok(hs.length > 0, `${sel} debe fijar min-height en px`);
    assert.ok(Math.max(...hs) >= 40, `${sel} mide menos de 40 px`);
  }
});

// El último bloque que fija el min-height de un selector es el que manda en la pantalla.
const ultimoMinHeight = (selector) => minHeights(selector).at(-1);

test('filtros y chips de la pantalla principal: zona táctil de al menos 40 px (también los botones +/− del mapa)', () => {
  for (const sel of ['.filters select', '.chips .chip']) {
    assert.ok(ultimoMinHeight(sel) >= 40, `${sel} mide menos de 40 px`);
  }
  const zoom = /^\.leaflet-touch \.leaflet-bar a\s*\{([^}]*)\}/m.exec(css)?.[1] ?? '';
  assert.match(zoom, /width:\s*40px/, 'los botones +/− del mapa deben medir 40 px de ancho');
  assert.match(zoom, /height:\s*40px/, 'y 40 px de alto');
});

test('todos los botones pequeños de la app (Quitar, Sí/No, Borrar, Recordármelo…) miden al menos 40 px', () => {
  assert.ok(ultimoMinHeight('.btn.small') >= 40, '.btn.small mide menos de 40 px');
  assert.ok(!/\.btn\.small\s*\{[^}]*min-height:\s*0\b/.test(css), 'ningún bloque debe quitarle el alto mínimo a .btn.small');
});

test('la franja «Te aconsejo» de arriba es un botón de al menos 40 px y no sale en el ordenador', () => {
  assert.ok(ultimoMinHeight('.best-strip-btn') >= 40, '.best-strip-btn mide menos de 40 px');
  assert.match(css, /@media \(min-width: 900px\) \{ \.best-strip \{ display: none !important; \} \}/);
});
