import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { deflateRawSync } from 'node:zlib';
import { leerZip, leerCsv, convertGps, createGpsLoader, GPS_FUELS } from '../server/gps.js';
import { byPriority } from '../server/copia.js';
import { FUEL_BY_KEY } from '../shared/fuels.js';

/** Un .zip con un solo fichero (deflate o sin comprimir), como los del Ministerio. */
function zip(nombre, contenido, { comprimir = true } = {}) {
  const datos = Buffer.from(contenido, 'latin1');
  const comp = comprimir ? deflateRawSync(datos) : datos;
  const n = Buffer.from(nombre);
  const local = Buffer.alloc(30);
  local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4); local.writeUInt16LE(comprimir ? 8 : 0, 8);
  local.writeUInt32LE(comp.length, 18); local.writeUInt32LE(datos.length, 22); local.writeUInt16LE(n.length, 26);
  const central = Buffer.alloc(46);
  central.writeUInt32LE(0x02014b50, 0); central.writeUInt16LE(20, 4); central.writeUInt16LE(20, 6); central.writeUInt16LE(comprimir ? 8 : 0, 10);
  central.writeUInt32LE(comp.length, 20); central.writeUInt32LE(datos.length, 24); central.writeUInt16LE(n.length, 28); central.writeUInt32LE(0, 42);
  const cuerpo = Buffer.concat([local, n, comp]);
  const dir = Buffer.concat([central, n]);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0); eocd.writeUInt16LE(1, 8); eocd.writeUInt16LE(1, 10);
  eocd.writeUInt32LE(dir.length, 12); eocd.writeUInt32LE(cuerpo.length, 16);
  return Buffer.concat([cuerpo, dir, eocd]);
}

const csv = (filas, fecha = '09/12/2026') => `; Fichero Generado por el MINETUR ${fecha}\n\n${filas.join('\n')}\n`;
const GOA = csv(['-2.46320, 36.83810, "ESTANCO 38 L-D: 24H 1,619 e"', '-5.99000, 37.39000, "CEPSA L-S: 07:00-22:00 1,689 e"', '-3.70000, 40.40000, "REPSOL L-D: 24H 1,699 e"', '-3.70000, 40.40000, "BP L-D: 24H 1,709 e"']);
const G95 = csv(['-2.46320, 36.83810, "ESTANCO 38 L-D: 24H 1,479 e"', '-5.99000, 37.39000, "CEPSA L-S: 07:00-22:00 1,509 e"']);
const base = (id, lat, lon, extra = {}) => ({ id, brand: 'X', address: `Calle ${id}`, locality: 'L', municipality: 'M', province: 'Almería', postalCode: '04001', lat, lon, schedule: '', saleType: 'P', margin: '', idMunicipio: '', idProvincia: '04', prices: { g95e5: 9.999, adblue: 1.2 }, ...extra });
const ref = [base('9001', 36.8381, -2.4632), base('9002', 37.39, -5.99), base('9003', 40.4, -3.7), base('9004', 40.4, -3.7), base('9005', 41, -4)];
const opts = { minStations: 1 };

test('lee un .zip comprimido o sin comprimir y rechaza lo que no es un .zip', () => {
  assert.equal(leerZip(zip('eess_GOA.csv', GOA)).toString('latin1'), GOA);
  assert.equal(leerZip(zip('eess_GOA.csv', GOA, { comprimir: false })).toString('latin1'), GOA);
  assert.throws(() => leerZip(Buffer.from('<html>404</html>')), /No es un fichero .zip/);
  assert.throws(() => leerZip(zip('a.csv', GOA).subarray(0, 40)), /zip/);
});

test('el CSV da longitud, latitud y precio, y la fecha de la cabecera; lo que no encaja se ignora', () => {
  const r = leerCsv(`${GOA}basura sin formato\n-1.0, 2.0, "SIN PRECIO L-D: 24H"\n`);
  assert.equal(r.fecha, '09/12/2026');
  assert.equal(r.puntos.length, 4);
  assert.deepEqual(r.puntos[0], { lon: -2.4632, lat: 36.8381, precio: 1.619 });
});

test('los precios del día se aplican a la última copia: dirección de la copia, precios de los ficheros', () => {
  const c = convertGps({ gasoleoA: leerCsv(GOA), g95e5: leerCsv(G95) }, ref, new Date('2026-12-09T12:00:00Z'), opts);
  assert.equal(c.fecha, '09/12/2026 00:31:00');
  assert.equal(c.fetchedAt, '2026-12-08T23:31:00.000Z', '00:31 peninsular en invierno = 23:31 UTC del día anterior');
  assert.deepEqual(c.stations.map((s) => s.id), ['9001', '9002'], 'sin precio, o dos en el mismo punto: fuera');
  assert.deepEqual(c.stations[0].prices, { gasoleoA: 1.619, g95e5: 1.479 }, 'el AdBlue y el precio viejo de la copia no se arrastran');
  assert.equal(c.stations[0].address, 'Calle 9001');
  assert.equal(c.descartadas, 3);
});

test('sin lista de referencia, o sin fecha, los ficheros GPS no sirven', () => {
  assert.throws(() => convertGps({ gasoleoA: leerCsv(GOA) }, [], new Date(), opts), /referencia/);
  assert.throws(() => convertGps({ gasoleoA: leerCsv('-1.0, 2.0, "A L-D: 24H 1,5 e"') }, ref, new Date(), opts), /fecha/);
  assert.throws(() => convertGps({ gasoleoA: leerCsv(GOA) }, ref, new Date()), /muy pocas/);
});

test('los carburantes de los ficheros existen en la app', () => {
  for (const f of GPS_FUELS) assert.ok(FUEL_BY_KEY[f.key], f.key);
  assert.equal(GPS_FUELS.filter((f) => f.core).length, 2);
});

test('el lector descarga los zips, tolera que falle un carburante raro y exige gasóleo A y gasolina 95', async () => {
  const sirve = { eess_GOA: zip('eess_GOA.csv', GOA), eess_G95E5: zip('eess_G95E5.csv', G95) };
  const srv = createServer((req, res) => {
    const f = /\/(eess_\w+)\.zip$/.exec(req.url)?.[1];
    if (sirve[f]) return res.end(sirve[f]);
    res.statusCode = f === 'eess_GNL' ? 503 : 404;
    res.end('no');
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const url = `http://127.0.0.1:${srv.address().port}`;
  try {
    const avisos = [];
    const carga = createGpsLoader({ url, minStations: 1, referencia: async () => ref, sleep: async () => {}, now: () => new Date('2026-12-09T12:00:00Z'), logger: { warn: (m) => avisos.push(m) } });
    const c = await carga();
    assert.equal(c.via, 'gps');
    assert.equal(c.stations.length, 2);
    assert.ok(avisos.some((m) => /sin 7 carburante/.test(m)), 'los fallos de carburantes raros se anotan');
    delete sirve.eess_GOA;
    await assert.rejects(createGpsLoader({ url, minStations: 1, referencia: async () => ref, sleep: async () => {} })(), /eess_GOA/);
  } finally {
    srv.close();
  }
});

test('el último recurso solo gana a la copia vieja si sus precios son más nuevos', async () => {
  const ahora = () => Date.parse('2026-12-09T12:00:00Z');
  const mala = async () => { throw new Error('caída'); };
  const copiaDe = (fetchedAt) => async () => ({ fetchedAt, via: 'github', stations: ref });
  const diaria = async (referencia) => ({ fetchedAt: '2026-12-08T23:31:00.000Z', via: 'gps', recibida: referencia });
  // copia de hace 2 días: ganan los ficheros del día, y reciben la copia como referencia sin volver a descargarla
  let r = await byPriority({ copia: copiaDe('2026-12-07T10:00:00.000Z'), geoportal: mala, lastResort: diaria, now: ahora })();
  assert.equal(r.via, 'gps');
  assert.equal(r.recibida, ref);
  // copia de hace 5 h (más nueva que los ficheros de la madrugada): se queda la copia
  r = await byPriority({ copia: copiaDe('2026-12-09T07:00:00.000Z'), geoportal: mala, lastResort: diaria, now: ahora })();
  assert.equal(r.via, 'github');
  // sin copia: los ficheros; si fallan todos, un error con el motivo de cada fuente
  assert.equal((await byPriority({ copia: mala, geoportal: mala, lastResort: diaria, now: ahora })()).via, 'gps');
  await assert.rejects(byPriority({ copia: mala, geoportal: mala, lastResort: mala, now: ahora })(), /copia: caída · caída · caída/);
});
