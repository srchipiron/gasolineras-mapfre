// Último recurso: los ficheros «para GPS» del Ministerio (geoportal.minetur.gob.es/ficherosCarburantes/eess_*.zip).
// Están en OTRO servidor que el Geoportal (responde siempre), pero se regeneran UNA vez al día (00:31) y solo traen,
// por carburante: longitud, latitud y un texto «RÓTULO horario precio e». Sin dirección ni IDEESS.
//
// Por eso no crean gasolineras: aplican los precios del día a la última copia buena (que sí tiene dirección, horario,
// IDEESS…), emparejando por coordenadas. Las gasolineras sin pareja se ignoran y las que comparten punto con otra
// (no se sabe cuál es cuál) se descartan antes que poner el precio en la equivocada. Los carburantes sin fichero
// (diésel premium, AdBlue…) se quitan: llevarían precios de un día distinto.
// La app avisa de que son precios de la madrugada («ficheros GPS del Ministerio, una vez al día»).

import { inflateRawSync } from 'node:zlib';
import { fetchBuffer, FetchError, mapLimit } from './http.js';
import { buildCopia, USER_AGENT } from './copia.js';
import { leerFechaExcel } from './excel.js';

/** «2026-12-22T00:31:00»: la hora oficial peninsular, sin zona (como parseFecha del Ministerio). */
export function horaMadrid(d) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
  }).formatToParts(d).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:${p.second}`;
}

export const DEFAULT_GPS_URL = 'https://geoportal.minetur.gob.es/ficherosCarburantes';

// Fichero -> clave de carburante de la app. `core`: sin estos dos no hay copia que valga.
export const GPS_FUELS = [
  { file: 'eess_GOA', key: 'gasoleoA', core: true },
  { file: 'eess_G95E5', key: 'g95e5', core: true },
  { file: 'eess_G98E5', key: 'g98e5' },
  { file: 'eess_G95E10', key: 'g95e10' },
  { file: 'eess_G98E10', key: 'g98e10' },
  { file: 'eess_GOB', key: 'gasoleoB' },
  { file: 'eess_GLP', key: 'glp' },
  { file: 'eess_GNC', key: 'gnc' },
  { file: 'eess_GNL', key: 'gnl' },
];

const MAX_DESCOMPRIMIDO = 20 * 1024 * 1024;

/** Contenido del primer fichero de un .zip (deflate o sin comprimir), leyendo el directorio central. */
export function leerZip(buf) {
  let fin = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 22 - 65535); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) { fin = i; break; }
  }
  if (fin < 0) throw new Error('No es un fichero .zip');
  const central = buf.readUInt32LE(fin + 16);
  if (central + 46 > buf.length || buf.readUInt32LE(central) !== 0x02014b50) throw new Error('Fichero .zip dañado');
  const metodo = buf.readUInt16LE(central + 10);
  const comprimido = buf.readUInt32LE(central + 20);
  const tam = buf.readUInt32LE(central + 24);
  const local = buf.readUInt32LE(central + 42);
  if (tam > MAX_DESCOMPRIMIDO) throw new Error('Fichero .zip demasiado grande');
  if (local + 30 > buf.length || buf.readUInt32LE(local) !== 0x04034b50) throw new Error('Fichero .zip dañado');
  const inicio = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
  const datos = buf.subarray(inicio, inicio + comprimido);
  if (inicio + comprimido > buf.length) throw new Error('Fichero .zip cortado');
  if (metodo === 0) return datos;
  if (metodo !== 8) throw new Error('Fichero .zip con una compresión no soportada');
  return inflateRawSync(datos, { maxOutputLength: MAX_DESCOMPRIMIDO });
}

/** Líneas `lon, lat, "RÓTULO horario 1,379 e"` -> [{ lat, lon, precio }]; la cabecera da la fecha («dd/mm/aaaa»). */
export function leerCsv(texto) {
  const puntos = [];
  let fecha = null;
  for (const linea of texto.split(/\r?\n/)) {
    if (linea.startsWith(';')) {
      fecha ??= /(\d{2}\/\d{2}\/\d{4})/.exec(linea)?.[1] ?? null;
      continue;
    }
    const m = /^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*,\s*"(.*)"\s*$/.exec(linea);
    if (!m) continue;
    const p = /(\d+,\d{2,3})\s*e\s*$/.exec(m[3]);
    const precio = p ? Number(p[1].replace(',', '.')) : NaN;
    if (Number.isFinite(precio) && precio > 0) puntos.push({ lon: Number(m[1]), lat: Number(m[2]), precio });
  }
  return { puntos, fecha };
}

const clave = (lat, lon) => `${Number(lat).toFixed(5)},${Number(lon).toFixed(5)}`;

/**
 * Aplica los precios de los ficheros a la lista de referencia.
 * @param {{[key: string]: {puntos: Array, fecha: string|null}}} porCarburante
 * @param {Array} referencia estaciones de la última copia buena (con dirección, IDEESS…)
 */
export function convertGps(porCarburante, referencia, now = new Date(), opts) {
  if (!Array.isArray(referencia) || !referencia.length) throw new Error('sin una lista de gasolineras de referencia no se pueden usar los ficheros GPS');
  const aIso = (f) => `${f.slice(6, 10)}-${f.slice(3, 5)}-${f.slice(0, 2)}`; // dd/mm/aaaa -> aaaa-mm-dd, para ordenar
  const fecha = Object.values(porCarburante).map((x) => x.fecha).filter(Boolean).sort((a, b) => aIso(a).localeCompare(aIso(b))).pop();
  if (!fecha) throw new Error('los ficheros GPS no dicen la fecha');
  // Se generan a las 00:31 (hora peninsular): esa es la hora de los precios.
  const hora = leerFechaExcel(`${fecha} 00:31`);
  if (!hora) throw new Error('los ficheros GPS traen una fecha rara');
  const instante = Math.min(Date.parse(hora.iso), now.getTime());

  // Cuántas gasolineras de la referencia hay en cada punto: con más de una no se sabe cuál es cuál.
  const enPunto = new Map();
  for (const st of referencia) enPunto.set(clave(st.lat, st.lon), (enPunto.get(clave(st.lat, st.lon)) ?? 0) + 1);

  const precios = {}; // key -> Map(coord -> [precio…])
  for (const [key, { puntos }] of Object.entries(porCarburante)) {
    const m = new Map();
    for (const p of puntos) (m.get(clave(p.lat, p.lon)) ?? m.set(clave(p.lat, p.lon), []).get(clave(p.lat, p.lon))).push(p.precio);
    precios[key] = m;
  }
  const stations = [];
  for (const st of referencia) {
    const k = clave(st.lat, st.lon);
    if (enPunto.get(k) !== 1) continue; // ambigua: se descarta
    const nuevos = {};
    for (const [key, m] of Object.entries(precios)) {
      const lista = m.get(k);
      if (lista?.length === 1) nuevos[key] = lista[0]; // si el fichero repite el punto, tampoco se sabe: se ignora
    }
    if (Object.keys(nuevos).length) stations.push({ ...st, prices: nuevos });
  }
  // Hora de Madrid sin «Z», como las demás fuentes: en UTC, de 00:00 a 02:00 caía en el día anterior (auditoría 22/12).
  const updatedAt = horaMadrid(new Date(instante));
  const copia = buildCopia({ fecha: `${fecha} 00:31:00`, updatedAt, stations }, new Date(instante), opts, true);
  copia.descartadas = referencia.length - stations.length;
  return copia;
}

const pausa = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * Función que el almacén llama para leer los ficheros GPS.
 * @param {() => Promise<Array>|Array} referencia estaciones con dirección e IDEESS (última copia buena)
 * El cargador recibe, opcionalmente, la lista de referencia ya leída (así no se vuelve a descargar).
 */
export function createGpsLoader({
  url = DEFAULT_GPS_URL, timeoutMs = 60000, attempts = 4, retryDelayMs = 3000, minStations, fuels = GPS_FUELS,
  referencia = () => [], now = () => new Date(), sleep = pausa, logger = {},
} = {}) {
  async function pedir(fuel) {
    let ultimo;
    for (let i = 1; i <= attempts; i++) {
      try {
        const zip = await fetchBuffer(`${url}/${fuel.file}.zip`, { timeoutMs, headers: { 'User-Agent': USER_AGENT } });
        return leerCsv(leerZip(zip).toString('latin1'));
      } catch (err) {
        ultimo = err;
        const reintentable = !(err instanceof FetchError) || err.status == null || err.status >= 500;
        if (!reintentable || i === attempts) break;
        await sleep(retryDelayMs);
      }
    }
    throw ultimo;
  }
  return async (referenciaYaLeida) => {
    const datos = {};
    const fallos = [];
    await mapLimit(fuels, 3, async (fuel) => {
      try {
        datos[fuel.key] = await pedir(fuel);
      } catch (err) {
        if (fuel.core) throw new Error(`Ficheros GPS: ${err.message} (${fuel.file})`);
        fallos.push(`${fuel.file}: ${err.message}`);
      }
    });
    if (fallos.length) logger.warn?.(`Ficheros GPS: sin ${fallos.length} carburante(s) esta vez (${fallos.join('; ')})`);
    let copia;
    try {
      copia = convertGps(datos, referenciaYaLeida?.length ? referenciaYaLeida : await referencia(), now(), { minStations });
    } catch (err) {
      throw new Error(`Ficheros GPS: ${err.message}`);
    }
    if (copia.descartadas) logger.warn?.(`Ficheros GPS: ${copia.descartadas} gasolineras de la copia anterior no tienen precio en los ficheros o comparten punto (se descartan)`);
    delete copia.descartadas;
    return { ...copia, via: 'gps' };
  };
}
