import { test } from 'node:test';
import assert from 'node:assert/strict';
import { enlaceViaje, MAX_PARADAS } from '../shared/viaje.js';

const ruta = [[40.4168, -3.7038], [40.0, -3.9], [39.8628, -4.0273]];

test('el viaje va al final de la ruta pasando por la gasolinera', () => {
  const u = new URL(enlaceViaje(ruta, [{ lat: 40.1, lon: -3.85 }]));
  assert.equal(u.origin + u.pathname, 'https://www.google.com/maps/dir/');
  assert.equal(u.searchParams.get('api'), '1');
  assert.equal(u.searchParams.get('destination'), '39.86280,-4.02730');
  assert.equal(u.searchParams.get('waypoints'), '40.10000,-3.85000');
  assert.equal(u.searchParams.get('travelmode'), 'driving');
  assert.equal(u.searchParams.get('origin'), null, 'sin origen: Google sale de donde estés');
});

test('varias paradas en orden y como mucho las que admite Google', () => {
  const paradas = Array.from({ length: 12 }, (_, i) => ({ lat: 40 + i / 100, lon: -3 }));
  const w = new URL(enlaceViaje(ruta, paradas)).searchParams.get('waypoints').split('|');
  assert.equal(w.length, MAX_PARADAS);
  assert.equal(w[0], '40.00000,-3.00000');
  assert.equal(w[1], '40.01000,-3.00000');
});

test('sin ruta no hay enlace; sin paradas, directo al destino', () => {
  assert.equal(enlaceViaje(null), null);
  assert.equal(enlaceViaje([[40, -3]]), null);
  assert.equal(new URL(enlaceViaje(ruta)).searchParams.get('waypoints'), null);
  assert.equal(new URL(enlaceViaje(ruta, [{ lat: 'x' }])).searchParams.get('waypoints'), null);
});
