import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resumenFiltros, leerFiltros } from '../public/js/filtros.js';

test('la línea plegada junta carburante, radio y orden', () => {
  const r = resumenFiltros({ fuel: 'Diésel', radio: '10 km', orden: 'Mejor para ti' });
  assert.equal(r.texto, 'Diésel · 10 km · Mejor para ti');
  assert.equal(r.extras, 0);
});

test('cuenta los filtros de más y los nombra en el título', () => {
  const r = resumenFiltros({ fuel: 'Diésel', radio: '5 km', orden: 'Precio', extras: ['Solo Club MAPFRE', 'Abiertas ahora', ''] });
  assert.equal(r.extras, 2);
  assert.equal(r.titulo, 'Diésel, 5 km, Precio, Solo Club MAPFRE, Abiertas ahora');
});

test('sin datos no rompe', () => {
  assert.deepEqual(resumenFiltros(), { texto: '', extras: 0, titulo: '' });
});

test('lee los controles: chips marcados y tipo de adherida distinto de «todas»', () => {
  const sel = (texto, value = 'x') => ({ value, selectedOptions: [{ textContent: texto }] });
  const els = {
    fuel: sel('Gasolina 95'), radius: sel('15 km'), sort: sel('Precio'),
    'only-mapfre': { checked: true }, 'open-now': { checked: false },
    'official-filter': sel('Solo colaboradoras', 'colaboradora'),
  };
  const f = leerFiltros({ getElementById: (id) => els[id] ?? null });
  assert.deepEqual(f, { fuel: 'Gasolina 95', radio: '15 km', orden: 'Precio', extras: ['Solo Club MAPFRE', 'Solo colaboradoras'] });
  els['official-filter'] = sel('Todas las adheridas', 'all');
  assert.deepEqual(leerFiltros({ getElementById: (id) => els[id] ?? null }).extras, ['Solo Club MAPFRE']);
});

test('en el móvil los filtros van plegados y el botón dice si están abiertos', () => {
  const css = readFileSync(new URL('../public/css/app.css', import.meta.url), 'utf8');
  const html = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
  assert.match(css, /\.controls:not\(\.filtros-abiertos\) \.filters \{ display: none; \}/);
  assert.match(html, /id="filtros-btn"[^>]*aria-expanded="false"[^>]*aria-controls="filtros"/);
  assert.match(html, /class="filters" id="filtros"/);
});
