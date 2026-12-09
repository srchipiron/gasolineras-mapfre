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
