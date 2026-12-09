import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { convertExcel, createExcelLoader, leerFechaExcel, EXCEL_FUELS } from '../server/excel.js';
import { readXls } from '../server/xls.js';
import { FUEL_BY_KEY } from '../shared/fuels.js';
import { libro, contenedor } from './helpers/xls-escritor.js';

const CAB = ['Provincia', 'Municipio', 'Localidad', 'Código postal', 'Dirección', 'Margen', 'Longitud', 'Latitud', 'Toma de datos',
  'Precio gasolina 95 E5', 'Precio gasóleo A', 'Precio gasóleo C', 'Precio gasóleo Premium', 'Rótulo', 'Tipo venta', 'Rem.', 'Horario'];
//         prov        mun         loc         cp       dirección              marg  lon          lat          toma               g95      goa      goc   goaP    rótulo   venta  rem   horario
const f1 = ['ALMERÍA', 'ALMERÍA', 'ALMERÍA', '04006', 'CALLE DEL PERÚ, 89', 'D', '-2,463200', '36,838100', '09/12/2026 15:50', '1,479', '1,619', '0,900', '', 'ESTANCO 38', 'P', 'dm', 'L-D: 24H'];
const f2 = ['SEVILLA', 'SEVILLA', 'SEVILLA', '41001', 'AVENIDA UNO, 1', 'I', '-5,990000', '37,390000', '09/12/2026 15:20', '1,509', '', '', '1,799', 'CEPSA', 'P', 'OM', 'L-S: 07:00-22:00'];
const f3 = ['MADRID', 'MADRID', 'MADRID', '28001', 'CALLE TRES, 3', 'N', '-3,700000', '40,400000', '09/12/2026 14:00', '1,559', '1,689', '', '', 'REPSOL', 'P', 'dm', 'L-D: 06:00-23:00'];
const f4 = ['MADRID', 'MADRID', 'MADRID', '28001', 'CALLE TRES, 5', 'N', '-3,700000', '40,400000', '09/12/2026 14:00', '1,569', '1,699', '', '', 'BP', 'P', 'dm', 'L-D: 24H'];
const f5 = ['MADRID', 'MADRID', 'MADRID', '28001', 'SIN PRECIOS', 'N', '-3,710000', '40,410000', '', '', '', '', '', 'VACÍA', 'P', 'dm', ''];
const tabla = (fecha = '09/12/2026 16:00', filas = [f1, f2, f3, f4, f5]) => [['Fecha:', fecha], ['Descripción:', 'Archivo de todos los productos…'], ['Siglas:', 'Margen - D: Derecho…'], CAB, ...filas];
const ref = [
  { id: '9001', lat: 36.8381, lon: -2.4632 },
  { id: '9002', lat: 37.39, lon: -5.99 },
  { id: '9003', lat: 40.4, lon: -3.7 },
  { id: '9004', lat: 40.4, lon: -3.7 }, // dos gasolineras en el mismo punto: se reparten por orden
];
const opts = { minStations: 1 };
const xls = (t) => contenedor(libro(t));

test('la fecha del Excel es hora peninsular: 16:00 en invierno es 15:00 UTC y en verano 14:00 UTC', () => {
  assert.deepEqual(leerFechaExcel('09/12/2026 16:00'), { fecha: '09/12/2026 16:00:00', iso: '2026-12-09T15:00:00.000Z' });
  assert.equal(leerFechaExcel('15/07/2026 16:00').iso, '2026-07-15T14:00:00.000Z');
  assert.equal(leerFechaExcel('mañana'), null);
});

test('el Excel se convierte en una copia: IDEESS por coordenadas, precios con coma, carburantes conocidos', () => {
  const c = convertExcel(readXls(xls(tabla())), ref, new Date('2026-12-09T15:30:00Z'), opts);
  assert.equal(c.fecha, '09/12/2026 16:00:00');
  assert.equal(c.fetchedAt, '2026-12-09T15:00:00.000Z');
  assert.deepEqual(c.stations.map((s) => s.id), ['9001', '9002', '9003', '9004'], 'sin precios no entra; misma coordenada = por orden');
  const a = c.stations[0];
  assert.deepEqual(a.prices, { g95e5: 1.479, gasoleoA: 1.619 }, 'el gasóleo C (0,9) se ignora');
  assert.equal(a.province, 'Almería');
  assert.equal(a.idProvincia, '04');
  assert.equal(a.postalCode, '04006');
  assert.equal(a.lat, 36.8381);
  assert.equal(a.lon, -2.4632);
  assert.equal(a.brand, 'ESTANCO 38');
  assert.equal(a.saleType, 'P');
  assert.deepEqual(c.stations[1].prices, { g95e5: 1.509, gasoleoP: 1.799 });
  assert.equal(c.sinPareja, 0);
});

test('las gasolineras sin pareja llevan un id estable derivado de sus coordenadas, y no pisan a ningún IDEESS', () => {
  const c = convertExcel(readXls(xls(tabla())), [], new Date('2026-12-09T15:30:00Z'), opts);
  assert.equal(c.sinPareja, 4);
  assert.equal(c.stations[0].id, 'x36838100_-2463200');
  const otra = convertExcel(readXls(xls(tabla())), [], new Date('2026-12-09T16:30:00Z'), opts);
  assert.deepEqual(otra.stations.map((s) => s.id), c.stations.map((s) => s.id), 'ids iguales de una descarga a otra');
  assert.deepEqual(c.stations.map((s) => s.id).slice(2), ['x40400000_-3700000', 'x40400000_-3700000_2'], 'dos en el mismo punto: sufijo por orden');
  assert.ok(c.stations.every((s) => /^x-?\d+_-?\d+(_\d+)?$/.test(s.id)));
});

test('una hora futura en el Excel no se acepta: la copia nunca es «del futuro»', () => {
  const c = convertExcel(readXls(xls(tabla('09/12/2026 23:00'))), ref, new Date('2026-12-09T15:30:00Z'), opts);
  assert.equal(c.fetchedAt, '2026-12-09T15:30:00.000Z');
});

test('un Excel con otro formato (sin fecha, sin cabecera o sin gasóleo A) se rechaza con un motivo claro', () => {
  const sinFecha = tabla().slice(1);
  assert.throws(() => convertExcel(readXls(xls(sinFecha)), ref, new Date(), opts), /fecha de los precios/);
  const sinCab = [['Fecha:', '09/12/2026 16:00'], ['otra', 'cosa'], ['x', 'y']];
  assert.throws(() => convertExcel(readXls(xls(sinCab)), ref, new Date(), opts), /fila de cabecera/);
  const t = tabla();
  t[3] = CAB.map((h) => (h === 'Precio gasóleo A' ? 'Precio otra cosa' : h));
  assert.throws(() => convertExcel(readXls(xls(t)), ref, new Date(), opts), /gasóleo A o gasolina 95/);
  assert.throws(() => convertExcel(readXls(xls(tabla())), ref, new Date()), /muy pocas/, 'con el mínimo real, 4 gasolineras no valen');
});

test('todos los carburantes del Excel apuntan a carburantes que existen en la app', () => {
  for (const key of Object.values(EXCEL_FUELS)) assert.ok(FUEL_BY_KEY[key], key);
});

test('el lector descarga el Excel, reintenta los 503 y se para ante un 403', async () => {
  const bueno = xls(tabla());
  let modo = 'caidas';
  let peticiones = 0;
  const srv = createServer((req, res) => {
    peticiones++;
    if (modo === 'bloqueo') { res.statusCode = 403; res.setHeader('cf-ray', 'abc-MAD'); return res.end('no'); }
    if (modo === 'caidas' && peticiones <= 2) { res.statusCode = 503; return res.end('mantenimiento'); }
    res.setHeader('content-type', 'application/vnd.ms-excel');
    res.end(bueno);
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const url = `http://127.0.0.1:${srv.address().port}/precios.xls`;
  try {
    const carga = createExcelLoader({ url, minStations: 1, referencia: async () => ref, retryDelayMs: 1, sleep: async () => {}, now: () => new Date('2026-12-09T15:30:00Z') });
    const c = await carga();
    assert.equal(c.via, 'excel');
    assert.equal(c.stations.length, 4);
    assert.equal(peticiones, 3, 'dos 503 y luego el fichero');
    assert.ok(!('sinPareja' in c));
    modo = 'bloqueo';
    peticiones = 0;
    await assert.rejects(createExcelLoader({ url, minStations: 1, sleep: async () => {} })(), /403 \(Cloudflare, Ray ID abc-MAD\)/);
    assert.equal(peticiones, 1, 'un 403 no se reintenta ni se rodea');
    modo = 'ok';
    srv.close();
  } finally {
    srv.close();
  }
});
