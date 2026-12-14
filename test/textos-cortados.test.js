import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('../public/css/app.css', import.meta.url), 'utf8');

// Lo que va a ser lo último que se aplique a .subtitle (la última regla suelta).
function lastRule(selector) {
  const re = new RegExp(`^${selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*\\{([^}]*)\\}`, 'gm');
  const all = [...css.matchAll(re)];
  return all.length ? all[all.length - 1][1] : '';
}

test('el lema de la cabecera pasa de línea y no se corta con «…»', () => {
  const rule = lastRule('.subtitle');
  assert.ok(rule, 'debe existir la regla .subtitle');
  assert.doesNotMatch(rule, /text-overflow:\s*ellipsis/);
  assert.doesNotMatch(rule, /white-space:\s*nowrap/);
});
