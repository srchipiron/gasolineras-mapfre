import { test } from 'node:test';
import assert from 'node:assert/strict';
import { leerRecientes, apuntarReciente, quitarReciente, MAX_RECIENTES } from '../public/js/recientes.js';

const memoria = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) }; };

test('los destinos recientes van arriba, sin repetir y como mucho 5', () => {
  const st = memoria();
  assert.deepEqual(leerRecientes(st), []);
  apuntarReciente('Toledo', 'Toledo', st);
  apuntarReciente('Sevilla', 'Sevilla', st);
  apuntarReciente('toledo', 'Toledo', st);
  assert.deepEqual(leerRecientes(st).map((d) => d.texto), ['toledo', 'Sevilla']);
  for (const c of ['A', 'B', 'C', 'D', 'E']) apuntarReciente(c, null, st);
  assert.equal(leerRecientes(st).length, MAX_RECIENTES);
  assert.equal(leerRecientes(st)[0].texto, 'E');
});

test('vacíos fuera, se pueden quitar y un guardado roto no rompe nada', () => {
  const st = memoria();
  apuntarReciente('   ', null, st);
  assert.deepEqual(leerRecientes(st), []);
  apuntarReciente('Cuenca', 'Cuenca, Castilla-La Mancha', st);
  assert.equal(leerRecientes(st)[0].etiqueta, 'Cuenca, Castilla-La Mancha');
  assert.deepEqual(quitarReciente('Cuenca', st), []);
  st.setItem('gm.rutas.recientes', '{roto');
  assert.deepEqual(leerRecientes(st), []);
  assert.deepEqual(leerRecientes(null), []);
});
