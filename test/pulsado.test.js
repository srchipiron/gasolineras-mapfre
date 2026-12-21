import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('../public/css/app.css', import.meta.url), 'utf8');
const js = readFileSync(new URL('../public/js/app.js', import.meta.url), 'utf8');

test('los botones tienen estado de pulsado', () => {
  assert.match(css, /\.btn:active:not\(:disabled\)[^{]*\{[^}]*transform:\s*scale\(/);
  assert.match(css, /\.mode-switch button:active/);
  assert.match(css, /\.chip:active/);
});

test('el pulsado se ve también en iPhone (escucha de toques)', () => {
  assert.match(js, /addEventListener\('touchstart', \(\) => \{\}, \{ passive: true \}\)/);
});

test('la animación del pulsado respeta «reducir movimiento»', () => {
  const m = /@media \(prefers-reduced-motion: no-preference\)\s*\{\s*\.btn, \.chip[^{]*\{[^}]*transition: transform/.exec(css);
  assert.ok(m, 'la transición del pulsado debe ir dentro de no-preference');
});

test('un botón deshabilitado se ve gris, no solo más claro', () => {
  const m = /\.btn:disabled:not\(\.round\)[^{]*\{([^}]*)\}/.exec(css);
  assert.ok(m, 'falta la regla de deshabilitado');
  assert.match(m[1], /background:\s*var\(--surface-2\)/);
  assert.match(m[1], /color:\s*var\(--muted\)/);
});

test('los diálogos no usan 100vw (se pasaría con barra de desplazamiento en escritorio)', () => {
  for (const sel of ['.card-dialog', 'dialog.sheet', 'dialog.bienvenida']) {
    const reglas = [...css.matchAll(new RegExp(`${sel.replace('.', '\\.')}\\s*\\{([^}]*)\\}`, 'g'))].map((x) => x[1]);
    assert.ok(reglas.length, `no encuentro ${sel}`);
    for (const r of reglas) assert.doesNotMatch(r, /100vw/, `${sel} usa 100vw`);
  }
});

test('Android no pinta el recuadro azul al tocar (tap highlight transparente)', () => {
  assert.match(css, /html\s*\{\s*-webkit-tap-highlight-color:\s*transparent;?\s*\}/);
});

test('en el móvil, Favoritas, Repostajes y Ajustes no llevan buscador ni mapa encima', () => {
  for (const tab of ['favorites', 'log', 'settings']) {
    assert.match(css, new RegExp(`body\\[data-tab="${tab}"\\] \\.controls`));
    assert.match(css, new RegExp(`body\\[data-tab="${tab}"\\] #map`));
  }
  assert.match(js, /document\.body\.dataset\.tab = tab/);
});
