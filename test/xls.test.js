import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readXls, XlsError } from '../server/xls.js';
import { libro, contenedor } from './helpers/xls-escritor.js';

const filas = [
  ['Fecha:', '09/12/2026 16:00'],
  ['Provincia', 'Dirección', 'Latitud', 'Precio'],
  ['ALMERÍA', 'CALLE Ñandú, 3', '36,84', 1.459],
  ['ΩMEGA', 'texto en griego Ω, fuera de latin1', { rk: 7 }, { rk: 1.25 }],
  ['SEVILLA', 'x'.repeat(300), { mulrk: [10, 20, 30] }],
];

test('lee textos, números, RK y MULRK de un Excel antiguo (contenedor normal)', () => {
  const r = readXls(contenedor(libro(filas)));
  assert.deepEqual(r[0], ['Fecha:', '09/12/2026 16:00']);
  assert.deepEqual(r[2], ['ALMERÍA', 'CALLE Ñandú, 3', '36,84', 1.459]);
  assert.deepEqual(r[3], ['ΩMEGA', 'texto en griego Ω, fuera de latin1', 7, 1.25]);
  assert.deepEqual(r[4], ['SEVILLA', 'x'.repeat(300), 10, 20, 30]);
});

test('los textos partidos entre registros CONTINUE se leen enteros (también al cambiar de 8 a 16 bits)', () => {
  // Con un límite de 40 bytes cada texto largo se parte varias veces, también en medio de los caracteres griegos.
  const r = readXls(contenedor(libro(filas, { limiteSst: 40 })));
  assert.equal(r[4][1], 'x'.repeat(300));
  assert.equal(r[3][1], 'texto en griego Ω, fuera de latin1');
  assert.equal(r[3][0], 'ΩMEGA');
  assert.equal(r[2][0], 'ALMERÍA');
});

test('un Excel pequeño que vive en el mini-flujo del contenedor también se lee', () => {
  const pequeno = [['Fecha:', '01/01/2027 10:00'], ['a', 'b', 3]];
  const wb = libro(pequeno);
  assert.ok(wb.length < 4096);
  assert.deepEqual(readXls(contenedor(wb, { pequeno: true })), pequeno);
});

test('un fichero que no es un Excel, o está cortado o dañado, da un error claro y no se cuelga', () => {
  assert.throws(() => readXls(Buffer.from('<html>503</html>')), XlsError);
  const bueno = contenedor(libro(filas));
  assert.throws(() => readXls(bueno.subarray(0, 700)), XlsError);
  const roto = Buffer.from(bueno);
  roto.writeUInt32LE(2, 512 + 3 * 4); // la cadena de sectores da una vuelta sobre sí misma
  assert.throws(() => readXls(roto), XlsError);
  assert.throws(() => readXls(Buffer.alloc(2000)), XlsError);
});
