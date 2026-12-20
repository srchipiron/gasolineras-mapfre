import { test } from 'node:test';
import assert from 'node:assert/strict';
import { actualizarHistorico, DIAS_HISTORICO } from '../server/historial.js';
import { historialPorTesela, serieDeHistorial, cambioSemana } from '../shared/cerca.js';

test('el histórico empieza con ayer y hoy y va añadiendo días', () => {
  let h = actualizarHistorico(null, { date: '2026-12-19', prices: { 1: { gasoleoA: 1.5 } } });
  h = actualizarHistorico(h, { date: '2026-12-20', prices: { 1: { gasoleoA: 1.48, g95e5: 1.6 }, 2: { gasoleoA: 1.4 } } });
  assert.deepEqual(h.dias, ['2026-12-19', '2026-12-20']);
  assert.deepEqual(h.prices[1], { gasoleoA: [1.5, 1.48], g95e5: [null, 1.6] });
  assert.deepEqual(h.prices[2], { gasoleoA: [null, 1.4] });
});

test('la misma fecha se sustituye (la última copia del día manda)', () => {
  let h = actualizarHistorico(null, { date: '2026-12-20', prices: { 1: { gasoleoA: 1.5 } } });
  h = actualizarHistorico(h, { date: '2026-12-20', prices: { 1: { gasoleoA: 1.45 } } });
  assert.deepEqual(h, { dias: ['2026-12-20'], prices: { 1: { gasoleoA: [1.45] } } });
});

test(`solo guarda ${DIAS_HISTORICO} días`, () => {
  let h = null;
  for (let d = 1; d <= 20; d++) h = actualizarHistorico(h, { date: `2026-12-${String(d).padStart(2, '0')}`, prices: { 1: { gasoleoA: 1 + d / 100 } } });
  assert.equal(h.dias.length, DIAS_HISTORICO);
  assert.equal(h.dias[0], '2026-12-07');
  assert.equal(h.prices[1].gasoleoA.at(-1), 1.2);
  assert.equal(h.prices[1].gasoleoA[0], 1.07);
});

test('historialPorTesela reparte el histórico por la zona de cada gasolinera', () => {
  const h = { dias: ['2026-12-19', '2026-12-20'], prices: { 1: { gasoleoA: [1.5, 1.48] }, 4: { gasoleoA: [1.3, 1.31] }, 9: { gasoleoA: [1, 1] } } };
  const copia = { stations: [{ id: '1', lat: 40.42, lon: -3.7 }, { id: '4', lat: 41.65, lon: -0.88 }] };
  const t = historialPorTesela(h, copia);
  assert.deepEqual(Object.keys(t).sort(), ['80_-8', '83_-2']);
  assert.deepEqual(t['80_-8'], { dias: h.dias, prices: { 1: h.prices[1] } });
});

test('serieDeHistorial da los puntos de un carburante para la gráfica', () => {
  const t = { dias: ['2026-12-19', '2026-12-20'], prices: { 1: { gasoleoA: [1.5, 1.48] } } };
  assert.deepEqual(serieDeHistorial(t, '1'), [
    { date: '2026-12-19', prices: { gasoleoA: 1.5 } },
    { date: '2026-12-20', prices: { gasoleoA: 1.48 } },
  ]);
  assert.deepEqual(serieDeHistorial(t, 'x'), []);
  assert.deepEqual(serieDeHistorial(null, '1'), []);
});

test('cambioSemana: cuánto ha cambiado en 7 días (o desde el primer dato)', () => {
  const pts = (vals) => vals.map((v, i) => ({ date: `2026-12-${String(10 + i).padStart(2, '0')}`, value: v }));
  assert.equal(cambioSemana(pts([1.5])), null);
  const c = cambioSemana(pts([1.6, 1.55, 1.5, 1.5, 1.5, 1.5, 1.5, 1.5, 1.47]));
  assert.equal(c.dias, 7);
  assert.equal(Math.round(c.delta * 1000), -80); // 1,47 − 1,55
  const corto = cambioSemana(pts([1.5, 1.52]));
  assert.equal(corto.dias, 1);
  assert.equal(Math.round(corto.delta * 1000), 20);
});
