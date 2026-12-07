// Banco de trampas: miles de casos del cálculo de tréboles, con datos al azar pero siempre los mismos (semilla fija),
// para que lo de días anteriores siga aguantando. Cada fallo que encuentre el taller se queda aquí como caso fijo
// (abajo, en «casos que ya fallaron»). Corre con `npm test`, sin gastar créditos.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_PROGRAM, percentFor, effectivePrice, treblesFor, capStatus, cappedAmount, weekStart, isoDay,
  daysUntilBoost, isBoostDay, waitAdvice, fuelEligible, eligibleAmount, trebolStatus, programExpired,
} from '../shared/treboles.js';

function azar(semilla) {
  let a = semilla >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const r = azar(20261207);
const entre = (a, b) => a + r() * (b - a);
const entero = (a, b) => Math.floor(entre(a, b + 1));
const fechaAzar = () => new Date(entero(2025, 2028), entero(0, 11), entero(1, 28) + (r() < 0.3 ? entero(0, 3) : 0), entero(0, 23), entero(0, 59));
const oficial = DEFAULT_PROGRAM.official;

test('trampas: cada día de cuatro años da 6 % del 1 al 5 y 3 % el resto', () => {
  let n = 0;
  for (let d = new Date(2025, 0, 1); d < new Date(2029, 0, 1); d.setDate(d.getDate() + 1)) {
    const esperado = d.getDate() <= 5 ? 6 : 3;
    assert.equal(percentFor(oficial, d), esperado, isoDay(d));
    assert.equal(isBoostDay(oficial, d), esperado === 6);
    // a última hora del día sigue siendo el mismo día
    assert.equal(percentFor(oficial, new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59)), esperado);
    n++;
  }
  assert.ok(n > 1400);
});

test('trampas: el precio con tréboles nunca sube, nunca baja más de lo debido y nunca sale negativo', () => {
  for (let i = 0; i < 5000; i++) {
    const precio = entre(0.5, 3);
    const pct = [0, 3, 6, entre(0, 10)][i % 4];
    const importe = r() < 0.5 ? entre(1, 400) : undefined;
    const e = effectivePrice(precio, pct, 1, { amountEur: importe, program: DEFAULT_PROGRAM });
    assert.ok(e <= precio + 1e-12, `sube: ${precio} ${pct}`);
    assert.ok(e >= precio * (1 - pct / 100) - 1e-12, `baja de más: ${precio} ${pct}`);
    assert.ok(e > 0);
    if (importe > 100) assert.ok(e > precio * (1 - pct / 100) - 1e-12, 'por encima del tope el descuento por litro se reparte');
  }
  assert.equal(effectivePrice(null, 6), null);
  assert.equal(effectivePrice(undefined, 6), null);
});

test('trampas: los tréboles de un repostaje nunca pasan del porcentaje ni salen negativos', () => {
  for (let i = 0; i < 3000; i++) {
    const importe = Math.round(entre(0, 500) * 100) / 100;
    const pct = r() < 0.5 ? 3 : 6;
    const t = treblesFor(eligibleAmount(importe), pct);
    assert.ok(t >= 0);
    // treblesFor redondea a céntimos: 34,50 € al 3 % = 1,035 → 1,04
    assert.ok(t <= Math.min(importe, 100) * pct / 100 + 0.0051, `${importe} ${pct} → ${t}`);
    assert.ok(t <= 6, 'con el tope de 100 € al día no se ganan más de 6 tréboles por repostaje');
  }
});

test('trampas: el tope de 100 € al día y 300 € a la semana aguanta repostajes seguidos', () => {
  for (let ronda = 0; ronda < 300; ronda++) {
    const log = [];
    const inicio = new Date(2026, entero(0, 11), entero(1, 28));
    for (let i = 0; i < 25; i++) {
      const d = new Date(inicio);
      d.setDate(d.getDate() + entero(0, 20));
      const fecha = isoDay(d);
      const importe = Math.round(entre(5, 150) * 100) / 100;
      const da = cappedAmount(importe, fecha, log);
      assert.ok(da >= 0 && da <= importe, 'nunca más de lo que pagas');
      log.push({ date: fecha, amount: importe, eligibleAmount: da, mapfre: r() < 0.9 });
    }
    for (const { date } of log) {
      const s = capStatus(date, log);
      assert.ok(s.day.used <= 100 + 1e-9, `día ${date}: ${s.day.used}`);
      assert.ok(s.week.used <= 300 + 1e-9, `semana de ${date}: ${s.week.used}`);
      assert.ok(s.left >= 0 && s.left <= 100);
    }
  }
});

test('trampas: la semana empieza siempre en lunes y contiene el día', () => {
  for (let i = 0; i < 2000; i++) {
    const d = fechaAzar();
    const iso = isoDay(d);
    const lunes = weekStart(iso);
    assert.equal(new Date(`${lunes}T12:00:00`).getDay(), 1, `${iso} → ${lunes}`);
    assert.ok(lunes <= iso);
    assert.ok((new Date(`${iso}T12:00:00`) - new Date(`${lunes}T12:00:00`)) / 86400000 <= 6);
  }
});

test('trampas: «faltan N días para el 6 %» siempre cae en día 1', () => {
  for (let i = 0; i < 2000; i++) {
    const d = fechaAzar();
    const n = daysUntilBoost(oficial, d);
    if (d.getDate() <= 5) { assert.equal(n, 0); continue; }
    const llega = new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
    assert.equal(llega.getDate(), 1, `${isoDay(d)} + ${n}`);
    assert.ok(n >= 1 && n <= 26);
    const consejo = waitAdvice({ price: entre(1, 2), litres: entre(5, 80), now: d });
    assert.equal(consejo.boostNow, false);
    assert.ok(consejo.extra >= 0 && consejo.extra <= 3, 'esperando no se ganan más de 3 tréboles (3 % de 100 €)');
  }
});

test('trampas: GLP y GNC nunca dan tréboles; el resto sí', () => {
  for (const f of ['glp', 'gnc']) assert.equal(fuelEligible(DEFAULT_PROGRAM, f), false, f);
  for (const f of ['gasoleoA', 'gasolina95E5', 'gasolina98E5', 'gasoleoPremium']) assert.equal(fuelEligible(DEFAULT_PROGRAM, f), true, f);
});

test('trampas: «¿te llegaron los tréboles?» según los días que han pasado', () => {
  for (let edad = 0; edad <= 40; edad++) {
    const hoy = new Date(2026, 11, 20);
    const dia = new Date(hoy);
    dia.setDate(dia.getDate() - edad);
    const e = { mapfre: true, treboles: 1.5, date: isoDay(dia) };
    const s = trebolStatus(e, isoDay(hoy));
    assert.equal(s.kind, edad < 10 ? 'waiting' : 'ask', `edad ${edad}`);
    assert.equal(trebolStatus({ ...e, confirmed: true }, isoDay(hoy)).kind, 'ok');
    assert.equal(trebolStatus({ ...e, confirmed: false }, isoDay(hoy)).left, 30 - edad);
  }
  assert.equal(trebolStatus({ mapfre: false, treboles: 2, date: '2026-12-01' }, '2026-12-20'), null);
  assert.equal(trebolStatus({ mapfre: true, treboles: 0, date: '2026-12-01' }, '2026-12-20'), null);
});

test('trampas: las condiciones valen hasta el último segundo de su último día', () => {
  const p = { ...DEFAULT_PROGRAM, validUntil: '2026-12-31' };
  assert.equal(programExpired(p, new Date(2026, 11, 31, 23, 59, 58)), false);
  assert.equal(programExpired(p, new Date(2027, 0, 1, 0, 0, 1)), true);
});

// ── Casos que ya fallaron alguna vez (no borrar: así no vuelven) ──
// (vacío por ahora; cada fallo nuevo del cálculo entra aquí con fecha y versión)
