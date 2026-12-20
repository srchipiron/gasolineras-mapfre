import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PASOS, BIENVENIDA_KEY, debeMostrar, marcarVista, pasoHtml } from '../public/js/bienvenida.js';

const memoria = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) }; };

test('la presentación sale solo la primera vez', () => {
  const s = memoria();
  assert.equal(debeMostrar(s), true);
  marcarVista(s);
  assert.equal(debeMostrar(s), false);
  assert.ok(s.getItem(BIENVENIDA_KEY));
});

test('sin almacenamiento no molesta', () => {
  const roto = { getItem() { throw new Error('no'); }, setItem() { throw new Error('no'); } };
  assert.equal(debeMostrar(roto), false);
  assert.doesNotThrow(() => marcarVista(roto));
});

test('cada paso tiene sus botones: Saltar al principio, Empezar al final', () => {
  assert.ok(PASOS.length >= 4 && PASOS.length <= 8, 'corta: unas pocas pantallas');
  const primero = pasoHtml(0);
  assert.match(primero, /data-bv="saltar"/);
  assert.match(primero, /data-bv="siguiente"/);
  assert.match(primero, /Paso 1 de/);
  const ultimo = pasoHtml(PASOS.length - 1);
  assert.match(ultimo, /data-bv="atras"/);
  assert.match(ultimo, /data-bv="fin"[^>]*>Empezar/);
});

test('no escribe porcentajes ni topes en euros (los de verdad salen en la app)', () => {
  const todo = PASOS.map((p) => `${p.titulo} ${p.texto} ${p.nota}`).join(' ');
  assert.doesNotMatch(todo, /\d\s*%/);
  assert.doesNotMatch(todo, /\d+\s*€/);
  assert.match(todo, /Mejor precio/);
  assert.match(todo, /Más tréboles/);
});

test('explica qué es un trébol y por qué compensa', () => {
  const todo = PASOS.map((p) => `${p.titulo} ${p.texto}`).join(' ');
  assert.match(todo, /¿Qué es un trébol\?/);
  assert.match(todo, /carnet en caja/);
  assert.match(todo, /descuento/);
  assert.match(todo, /¿Por qué compensa\?/);
});
