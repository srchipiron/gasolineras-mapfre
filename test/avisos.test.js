import { test } from 'node:test';
import assert from 'node:assert/strict';
import { textoDeHtml, leerCondiciones, compararCondiciones, revisarFechas } from '../scripts/avisos.mjs';
import { DEFAULT_PROGRAM, cloneProgram } from '../shared/treboles.js';

// Trozo real de la web de Club MAPFRE (7/12/2026), con sus etiquetas y espacios raros.
const PAGINA = `<html><head><style>.x{width:100%}</style><script>var a="6 %";</script></head><body>
<p>Promoción permanente <strong>del 1 al 5 de cada mes</strong>, te devolvemos el <b>6 %</b> de tu repostaje en Tréboles.
El resto del mes, te devolvemos el 3&nbsp;% en Tréboles.</p>
<p>El descuento máximo a aplicar será sobre una compra máxima de combustible de 100 € al día o de 300 € en la misma semana.</p>
<p>Oferta válida hasta el 31 de diciembre de 2026. 1 Trébol = 1 € de descuento en tu seguro.</p></body></html>`;

test('lee las condiciones de la web de Club MAPFRE', () => {
  const leido = leerCondiciones(textoDeHtml(PAGINA));
  assert.deepEqual(leido, {
    boostFromDay: 1, boostToDay: 5, boostPercent: 6, percent: 3, perDay: 100, perWeek: 300, validUntil: '2026-12-31',
  });
  assert.deepEqual(compararCondiciones(leido), []);
});

test('avisa si la web cambia un porcentaje, un tope o la fecha', () => {
  const nueva = PAGINA.replace('3&nbsp;%', '2,5 %').replace('300 €', '250 €').replace('31 de diciembre de 2026', '30 de junio de 2027');
  const avisos = compararCondiciones(leerCondiciones(textoDeHtml(nueva)));
  assert.equal(avisos.length, 3);
  assert.match(avisos.join('\n'), /2\.5%.*3%/);
  assert.match(avisos.join('\n'), /250 €/);
  assert.match(avisos.join('\n'), /2027-06-30/);
  assert.ok(avisos.every((a) => /Javi/.test(a)));
});

test('si la web ya no dice algo, avisa de que hay que mirarla', () => {
  const avisos = compararCondiciones(leerCondiciones('Página en obras'));
  assert.equal(avisos.length, 7);
  assert.ok(avisos.every((a) => /No encuentro/.test(a)));
});

test('caducidad de las condiciones y lista de adheridas vieja', () => {
  const adheridas = { updatedAt: '2026-11-19' };
  assert.deepEqual(revisarFechas({ adheridas, hoy: '2026-11-25' }), []);
  assert.match(revisarFechas({ adheridas, hoy: '2026-12-07' })[0], /caducan el 2026-12-31\./);
  assert.match(revisarFechas({ adheridas, hoy: '2027-01-01' })[0], /caducaron/);
  const vieja = revisarFechas({ program: { ...cloneProgram(), validUntil: null }, adheridas, hoy: '2027-01-08' });
  assert.equal(vieja.length, 1);
  assert.match(vieja[0], /más de 50 días/);
  assert.match(revisarFechas({ program: DEFAULT_PROGRAM, adheridas: {}, hoy: '2026-11-20' })[0], /No encuentro la fecha/);
});
