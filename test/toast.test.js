import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crearToast } from '../public/js/toast.js';

function montar() {
  const clases = new Set();
  const caja = { textContent: '', classList: { add: (c) => clases.add(c), remove: (c) => clases.delete(c) } };
  const timers = new Map(); let n = 0;
  const reloj = { setTimeout: (fn) => { timers.set(++n, fn); return n; }, clearTimeout: (id) => timers.delete(id) };
  const t = crearToast(() => caja, reloj);
  const pasarTiempo = () => { for (const [id, fn] of [...timers]) { timers.delete(id); fn(); } };
  return { t, caja, visible: () => clases.has('show'), pasarTiempo };
}

test('una pista se quita al buscar, localizarse o cambiar de pestaña', () => {
  const { t, caja, visible } = montar();
  t.mostrar('Escribe una dirección o pulsa 📍 para buscar cerca de ti', 5000, { pista: true });
  assert.ok(visible());
  t.quitarPista();
  assert.ok(!visible());
  assert.equal(caja.textContent, 'Escribe una dirección o pulsa 📍 para buscar cerca de ti');
});

test('un aviso normal no se quita con quitarPista (p. ej. «No se encontró…» tras buscar)', () => {
  const { t, visible } = montar();
  t.mostrar('Escribe una dirección o pulsa 📍…', 5000, { pista: true });
  t.mostrar('No se encontró «Mardid»');
  t.quitarPista();
  assert.ok(visible());
});

test('los avisos se van solos al acabar su tiempo', () => {
  const { t, visible, pasarTiempo } = montar();
  t.mostrar('Copiado al portapapeles');
  pasarTiempo();
  assert.ok(!visible());
  t.mostrar('Pista', 5000, { pista: true });
  pasarTiempo();
  t.mostrar('Otro');
  t.quitarPista();
  assert.ok(visible(), 'la pista caducada no deja marcado el aviso siguiente');
});
