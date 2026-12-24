// Revisión de buenas prácticas (skill best-practices, 1.56.5): cabeceras de seguridad de la página.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { StationStore } from '../server/store.js';
import { createHttpServer } from '../server/app.js';
import { createDemoGeocoder, createDemoRouter, createDemoHistory } from '../server/demo.js';

const raw = JSON.parse(readFileSync(new URL('./fixtures/minetur-sample.json', import.meta.url)));
const quiet = { info() {}, warn() {}, error() {} };

async function conServidor(f) {
  const store = new StationStore({ load: async () => raw, refreshMs: 0, logger: quiet });
  await store.init();
  const server = createHttpServer({ store, geocoder: createDemoGeocoder(), router: createDemoRouter(), history: createDemoHistory(), logger: quiet });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  try { await f(`http://127.0.0.1:${server.address().port}`); } finally { server.close(); }
}

test('la página lleva CSP estricta, permisos mínimos y aislamiento de ventana', () => conServidor(async (base) => {
  const res = await fetch(`${base}/`);
  assert.equal(res.status, 200);
  const csp = res.headers.get('content-security-policy');
  for (const d of ["script-src 'self'", "object-src 'none'", "form-action 'self'", "frame-ancestors 'none'", "base-uri 'self'"]) assert.ok(csp.includes(d), d);
  const permisos = res.headers.get('permissions-policy');
  assert.match(permisos, /geolocation=\(self\)/);
  assert.match(permisos, /screen-wake-lock=\(self\)/);
  assert.match(permisos, /camera=\(\)/);
  assert.equal(res.headers.get('cross-origin-opener-policy'), 'same-origin');
  assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(res.headers.get('strict-transport-security'), null, 'en http (local) no se manda HSTS');
}));

test('detrás de HTTPS (Render) se manda HSTS, sin includeSubDomains', () => conServidor(async (base) => {
  const res = await fetch(`${base}/`, { headers: { 'X-Forwarded-Proto': 'https' } });
  assert.equal(res.headers.get('strict-transport-security'), 'max-age=31536000');
}));

test('la leyenda del mapa no dice que el precio va con tréboles (es el del surtidor)', () => {
  const mapa = readFileSync(new URL('../public/js/map.js', import.meta.url), 'utf8');
  assert.doesNotMatch(mapa, /precio ya con tréboles/);
});
