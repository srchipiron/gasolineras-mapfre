import { test } from 'node:test';
import assert from 'node:assert/strict';
import { iniciarAtras, _reiniciar } from '../public/js/atras.js';

// Ventana de mentira: historial en un array y ventanas cuyo «open» avisa al observador.
function montar() {
  _reiniciar();
  const entradas = [null]; let pos = 0; const pops = []; const timers = [];
  const observadores = new Map();
  const win = {
    history: {
      pushState(s) { entradas.splice(pos + 1); entradas.push(s); pos++; },
      replaceState(s) { entradas[pos] = s; },
      back() { if (pos > 0) { pos--; pops.push(true); } },
    },
    MutationObserver: class { constructor(fn) { this.fn = fn; } observe(el) { observadores.set(el, this.fn); } },
    setTimeout: (fn) => { timers.push(fn); return timers.length; },
    clearTimeout: (id) => { timers[id - 1] = null; },
    listeners: [], addEventListener(t, fn) { this.listeners.push(fn); },
    document: { getElementById: (id) => dialogs.find((d) => d.id === id) },
  };
  const dialogs = ['detail', 'refuel'].map((id) => ({
    id, open: false,
    showModal() { this.open = true; observadores.get(this)(); },
    close() { this.open = false; observadores.get(this)(); },
  }));
  let enCerca = 0;
  const atras = iniciarAtras({ dialogs, volverACerca: () => { enCerca++; }, win });
  const correr = () => { while (timers.length) { const f = timers.shift(); f?.(); } while (pops.length) { pops.shift(); win.listeners.forEach((f) => f()); } };
  const pulsarAtras = () => { win.history.back(); correr(); };
  return { win, dialogs, atras, correr, pulsarAtras, pos: () => pos, cerca: () => enCerca };
}

test('«atrás» cierra la ficha en vez de salir de la app', () => {
  const t = montar();
  const [ficha] = t.dialogs;
  ficha.showModal(); t.correr();
  assert.equal(t.pos(), 1);
  t.pulsarAtras();
  assert.equal(ficha.open, false);
  assert.equal(t.pos(), 0);
});

test('cerrar la ficha con su botón quita su entrada del historial', () => {
  const t = montar();
  const [ficha] = t.dialogs;
  ficha.showModal(); t.correr();
  ficha.close(); t.correr();
  assert.equal(t.pos(), 0);
});

test('de la ficha al repostaje: «atrás» cierra el repostaje y no deja entradas de más', () => {
  const t = montar();
  const [ficha, repostaje] = t.dialogs;
  ficha.showModal(); t.correr();
  ficha.close(); repostaje.showModal(); t.correr();
  assert.equal(t.pos(), 1);
  t.pulsarAtras();
  assert.equal(repostaje.open, false);
  assert.equal(t.pos(), 0);
});

test('en otra pestaña, «atrás» vuelve a «Cerca»', () => {
  const t = montar();
  t.atras.alCambiarPestana('log');
  t.atras.alCambiarPestana('settings');
  assert.equal(t.pos(), 1, 'cambiar entre pestañas no apila entradas');
  t.pulsarAtras();
  assert.equal(t.cerca(), 1);
  t.atras.alCambiarPestana('favorites');
  t.atras.alCambiarPestana('results'); t.correr();
  assert.equal(t.pos(), 0, 'volver a «Cerca» tocando quita la entrada');
});
