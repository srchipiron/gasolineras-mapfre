import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('../public/css/app.css', import.meta.url), 'utf8');
const root = css.slice(0, css.indexOf(':root[data-theme="dark"]'));
const color = (name) => {
  const m = new RegExp(`--${name}:\\s*#([0-9a-f]{6})`, 'i').exec(root);
  assert.ok(m, `falta --${name} en el tema claro`);
  return [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16));
};
const lum = ([r, g, b]) => {
  const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
};
const contraste = (a, b) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);

test('el gris de los textos secundarios (tema claro) llega a 4,5:1 sobre todos los fondos', () => {
  const muted = color('muted');
  for (const fondo of ['bg', 'surface', 'surface-2', 'accent-soft']) {
    const c = contraste(muted, color(fondo));
    assert.ok(c >= 4.5, `--muted sobre --${fondo}: ${c.toFixed(2)} (mínimo 4,5)`);
  }
});

// ---- Texto sobre el color de acento y el de «modo «Más tréboles»», en cada tema ----
const bloques = [...css.matchAll(/:root[^{]*\{([^{}]*)\}/g)].map((m) => m[1]);
const valor = (bloque, nombre) => {
  const m = new RegExp(`--${nombre}:\\s*#([0-9a-f]{6})`, 'i').exec(bloque);
  return m ? [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16)) : null;
};

test('el texto sobre el acento y sobre el azul de «Más tréboles» se lee en el tema claro y en los dos oscuros', () => {
  const conAcento = bloques.filter((b) => valor(b, 'accent'));
  const conTercero = bloques.filter((b) => valor(b, 'company'));
  assert.equal(conTercero.length, 3, 'claro + dos bloques oscuros');
  assert.ok(conAcento.length >= 3);
  for (const [fondo, tinta, lista] of [['accent', 'accent-text', conAcento], ['company', 'company-text', conTercero]]) {
    for (const b of lista) {
      assert.ok(valor(b, tinta), `un tema define --${fondo} pero no --${tinta}`);
      const c = contraste(valor(b, tinta), valor(b, fondo));
      assert.ok(c >= 4.5, `--${tinta} sobre --${fondo}: ${c.toFixed(2)} (mínimo 4,5)`);
    }
  }
});

test('los botones de acento/«Más tréboles» no fijan el texto en blanco: usan el token del tema', () => {
  assert.match(css, /\.btn\.following \{[^}]*color: var\(--accent-text\)/);
  assert.match(css, /\[data-mode="company"\]\[aria-checked="true"\] \{ background: var\(--company\); color: var\(--company-text\)/);
});

test('un desplegable dentro de un chip también enseña el foco del teclado', () => {
  assert.match(css, /\.chip:has\(select:focus-visible\)/);
});

test('UX 1.55: la lista no pone «Abierta» en cada fila y el porqué de «Te aconsejo» va plegado', async () => {
  const { readFileSync } = await import('node:fs');
  const render = readFileSync(new URL('../public/js/render.js', import.meta.url), 'utf8');
  assert.doesNotMatch(render, /badge ok">Abierta</);
  assert.match(render, /Cierra antes de llegar/);
  assert.match(render, /<details class="porque"><summary>¿Por qué esta\?<\/summary>/);
  assert.match(render, /<details class="comparar">/);
  assert.doesNotMatch(render, /<p class="small">\$\{why\}<\/p>/, 'un <details> no puede ir dentro de un <p>');
});

test('UX 1.55.1: en la lista, el coste de tus litros no se corta con «…»', () => {
  const reglas = [...css.matchAll(/^\.result \.meta\s*\{([^}]*)\}/gm)].map((m) => m[1]);
  assert.match(reglas.at(-1), /white-space:\s*normal/);
});

test('Ruta: con una ruta en pantalla el formulario se pliega en «✎ Cambiar»', async () => {
  const { readFileSync } = await import('node:fs');
  const index = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
  const app = readFileSync(new URL('../public/js/app.js', import.meta.url), 'utf8');
  assert.match(index, /<div id="route-edit">\s*<form id="route-form"/);
  assert.match(app, /el\.hidden = !!state\.route && !state\.routeEditing/);
  assert.equal((app.match(/state\.routeEditing = false; \/\/ ruta nueva/g) ?? []).length, 2, 'ruta buscada y track');
  assert.match(app, /data-route-cambiar/);
});

test('Ajustes por secciones plegables: «Importar la lista oficial» abre la sección de las adheridas', async () => {
  const { readFileSync } = await import('node:fs');
  const leer = (f) => readFileSync(new URL(`../public/js/${f}`, import.meta.url), 'utf8');
  const ajustes = leer('views/settings.js');
  assert.match(ajustes, /const abiertas = new Set\(\['tus-vehiculos'\]\)/, 'de inicio, solo «Tus vehículos» abierta');
  assert.match(ajustes, /<h3>Tus vehículos<\/h3>/);
  assert.match(ajustes, /<h3>Gasolineras adheridas a Club MAPFRE<\/h3>/);
  assert.match(leer('render.js'), /data-sec="gasolineras-adheridas-a-club-mapfre"/);
  // El clic se apunta en su propia sección, no en la última del bucle.
  assert.match(ajustes, /const este = sec;\s*sum\.addEventListener\('click', \(\) => \(este\.open/);
});

test('el verde de acento (tema claro) llega a 4,5:1 como texto sobre el fondo y las tarjetas', () => {
  for (const fondo of ['bg', 'surface']) {
    const c = contraste(color('accent'), color(fondo));
    assert.ok(c >= 4.5, `--accent sobre --${fondo}: ${c.toFixed(2)} (mínimo 4,5)`);
  }
});

test('revisión 1.56.1: sin retraso de doble toque, fichas sin arrastrar el fondo y puntos del mapa de 24 px al tocar', () => {
  assert.match(css, /html \{ touch-action: manipulation; \}/);
  assert.match(css, /dialog\.sheet, dialog\.card-dialog \{ overscroll-behavior: contain; \}/);
  assert.match(css, /\.pin-wrap:has\(> \.dot\)::before \{[^}]*inset: -5px/);
});
