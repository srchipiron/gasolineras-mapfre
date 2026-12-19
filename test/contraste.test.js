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
