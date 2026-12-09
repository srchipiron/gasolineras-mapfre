// Segunda fuente oficial de reserva: el Excel de precios del Geoportal de Gasolineras
// (geoportalgasolineras.es/geoportal/resources/files/preciosEESS_es.xls), con TODOS los carburantes en un solo
// fichero de unos 8 MB. Se regenera cada hora con los precios de ese momento. Es del mismo servidor Apache que la
// búsqueda del Geoportal (también da 503 a ratos), pero es un GET sencillo de un fichero.
//
// Particularidades (ver docs/taller/informes/2026-12-09-copia-fiable.md):
//  - NO trae el IDEESS: se recupera por coordenadas (6 decimales, idénticas a las del Ministerio) con una lista de
//    referencia (la última copia buena). Las que no tienen pareja llevan un id estable derivado de sus coordenadas
//    («x» + lat y lon en millonésimas), que no choca con ningún IDEESS ni con la lista de adheridas;
//  - los números van como texto con coma decimal, y la hora de los precios es la de la celda «Fecha:» (peninsular).

import { fetchBuffer, FetchError } from './http.js';
import { parseResponse } from './minetur.js';
import { buildCopia, USER_AGENT } from './copia.js';
import { idProvincia } from './geoportal.js';
import { readXls } from './xls.js';
import { PROVINCIAS } from '../shared/provincias.js';
import { FUEL_BY_KEY } from '../shared/fuels.js';

export const DEFAULT_EXCEL_URL = 'https://geoportalgasolineras.es/geoportal/resources/files/preciosEESS_es.xls';

const norm = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

// Cabecera del Excel (sin acentos ni mayúsculas) -> clave de carburante de la app. Las columnas que no están aquí
// (gasóleo C, metanol, amoniaco, % de bioalcohol y de éster…) se ignoran.
export const EXCEL_FUELS = {
  'precio gasolina 95 e5': 'g95e5', 'precio gasolina 95 e10': 'g95e10', 'precio gasolina 95 e5 premium': 'g95e5p',
  'precio gasolina 98 e5': 'g98e5', 'precio gasolina 98 e10': 'g98e10', 'precio gasoleo a': 'gasoleoA',
  'precio gasoleo premium': 'gasoleoP', 'precio gasoleo b': 'gasoleoB', 'precio bioetanol': 'bioetanol',
  'precio biodiesel': 'biodiesel', 'precio gases licuados del petroleo': 'glp', 'precio gas natural comprimido': 'gnc',
  'precio gas natural licuado': 'gnl', 'precio hidrogeno': 'hidrogeno', 'precio gasolina 95 e25': 'gasolina95E25',
  'precio gasolina 95 e85': 'gasolina95E85', 'precio adblue': 'adblue', 'precio diesel renovable': 'dieselRenovable',
  'precio gasolina renovable': 'gasolinaRenovable', 'precio bgnc': 'biogasNaturalComprimido', 'precio bgnl': 'biogasNaturalLicuado',
};

const num = (v) => {
  const n = typeof v === 'number' ? v : Number(String(v ?? '').trim().replace(',', '.'));
  return Number.isFinite(n) ? n : null;
};
const texto = (v) => (v == null ? '' : String(v).trim());
const clave = (lat, lon) => `${lat.toFixed(6)},${lon.toFixed(6)}`;

/** "09/12/2026 16:00" (hora peninsular) -> { fecha: "09/12/2026 16:00:00", iso: instante UTC en ISO } */
export function leerFechaExcel(valor) {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})\s+(\d{1,2}):(\d{2})/.exec(texto(valor));
  if (!m) return null;
  const [, d, mo, y, h, mi] = m.map(Number);
  const pegadoUtc = Date.UTC(y, mo - 1, d, h, mi);
  // Diferencia de Madrid con UTC en ese momento (1 h en invierno, 2 en verano), sin depender de la zona del servidor.
  const trozos = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
      .formatToParts(new Date(pegadoUtc)).map((x) => [x.type, x.value]),
  );
  const enMadrid = Date.UTC(trozos.year, trozos.month - 1, trozos.day, trozos.hour, trozos.minute);
  const iso = new Date(pegadoUtc - (enMadrid - pegadoUtc)).toISOString();
  return { fecha: `${m[1]}/${m[2]}/${m[3]} ${String(h).padStart(2, '0')}:${m[5]}:00`, iso };
}

/**
 * Convierte las filas del Excel en una copia (formato de server/copia.js).
 * @param {Array<Array>} filas salida de readXls
 * @param {Array<{id, lat, lon}>} referencia estaciones con IDEESS conocido (la última copia buena)
 */
export function convertExcel(filas, referencia = [], now = new Date(), opts) {
  const fecha = leerFechaExcel(filas.find((f) => norm(f?.[0]) === 'fecha:')?.[1]);
  if (!fecha) throw new Error('El Excel del Geoportal no dice la fecha de los precios');
  const cab = filas.findIndex((f) => norm(f?.[0]) === 'provincia');
  if (cab < 0) throw new Error('Formato inesperado del Excel del Geoportal: falta la fila de cabecera');
  const col = {};
  const combustibles = []; // [índice de columna, clave]
  filas[cab].forEach((h, i) => {
    const n = norm(h);
    if (n && col[n] === undefined) col[n] = i;
    if (EXCEL_FUELS[n]) combustibles.push([i, EXCEL_FUELS[n]]);
  });
  for (const c of ['provincia', 'municipio', 'direccion', 'latitud', 'longitud', 'rotulo']) {
    if (col[c] === undefined) throw new Error(`Formato inesperado del Excel del Geoportal: falta la columna «${c}»`);
  }
  if (!combustibles.some(([, k]) => k === 'gasoleoA') || !combustibles.some(([, k]) => k === 'g95e5')) {
    throw new Error('Formato inesperado del Excel del Geoportal: faltan las columnas de gasóleo A o gasolina 95');
  }

  // IDEESS por coordenadas. Si en un mismo punto hay varias gasolineras, se reparten por orden.
  const porCoord = new Map();
  for (const st of referencia) {
    if (!Number.isFinite(st?.lat) || !Number.isFinite(st?.lon) || !st.id) continue;
    const k = clave(st.lat, st.lon);
    (porCoord.get(k) ?? porCoord.set(k, []).get(k)).push(String(st.id));
  }

  const lista = [];
  const usados = new Set();
  for (const f of filas.slice(cab + 1)) {
    if (!f) continue;
    const lat = num(f[col.latitud]);
    const lon = num(f[col.longitud]);
    if (lat == null || lon == null) continue;
    let id = porCoord.get(clave(lat, lon))?.shift();
    if (!id) {
      // Sin pareja: id derivado de las coordenadas; si hay varias en el mismo punto, un sufijo por orden (_2, _3…).
      const base = `x${Math.round(lat * 1e6)}_${Math.round(lon * 1e6)}`;
      id = base;
      for (let k = 2; usados.has(id); k++) id = `${base}_${k}`;
    }
    if (usados.has(id)) continue; // un IDEESS repetido en dos filas: se queda la primera
    usados.add(id);
    const cp = texto(f[col['codigo postal']]);
    const prov = idProvincia({ codPostal: cp, provincia: f[col.provincia] });
    const raw = {
      IDEESS: id, 'Rótulo': texto(f[col.rotulo]), 'Dirección': texto(f[col.direccion]), Localidad: texto(f[col.localidad]),
      Municipio: texto(f[col.municipio]), Provincia: PROVINCIAS[prov] ?? texto(f[col.provincia]), IDProvincia: prov,
      'C.P.': cp, Latitud: String(lat), 'Longitud (WGS84)': String(lon), Horario: texto(f[col.horario]),
      'Tipo Venta': texto(f[col['tipo venta']]) || 'P', Margen: texto(f[col.margen]),
    };
    for (const [i, key] of combustibles) {
      const precio = num(f[i]);
      if (precio != null && precio > 0) raw[FUEL_BY_KEY[key].field] = String(precio);
    }
    lista.push(raw);
  }
  const instante = Math.min(Date.parse(fecha.iso), now.getTime()); // nunca una hora futura
  const parsed = parseResponse({ Fecha: fecha.fecha, ResultadoConsulta: 'OK', ListaEESSPrecio: lista });
  parsed.stations = parsed.stations.filter((st) => Object.keys(st.prices).length);
  const copia = buildCopia({ ...parsed }, new Date(instante), opts, true);
  copia.sinPareja = copia.stations.filter((st) => /^x-?\d+_-?\d+(_\d+)?$/.test(st.id)).length; // sin IDEESS conocido (para el registro)
  return copia;
}

const pausa = (ms) => new Promise((r) => setTimeout(r, ms));
const sePuedeReintentar = (err) => !(err instanceof FetchError) || err.status == null || err.status >= 500;

/**
 * Función que el almacén llama para leer los precios del Excel del Geoportal.
 * @param {() => Array} referencia estaciones con IDEESS (por ejemplo `() => store.stations`)
 */
export function createExcelLoader({
  url = DEFAULT_EXCEL_URL, timeoutMs = 90000, attempts = 8, retryDelayMs = 4000, minStations, referencia = () => [],
  now = () => new Date(), sleep = pausa, logger = {},
} = {}) {
  return async () => {
    let ultimo;
    let buf;
    for (let i = 1; i <= attempts; i++) {
      try {
        buf = await fetchBuffer(url, { timeoutMs, headers: { 'User-Agent': USER_AGENT, Connection: 'close' } });
        break;
      } catch (err) {
        ultimo = err;
        // Un 403/429 (protección o límite) no se reintenta ni se rodea.
        if (!sePuedeReintentar(err) || i === attempts) throw new Error(`Excel del Geoportal: ${err.message}`);
        await sleep(retryDelayMs);
      }
    }
    if (!buf) throw ultimo;
    let copia;
    try {
      copia = convertExcel(readXls(buf), await referencia(), now(), { minStations });
    } catch (err) {
      throw new Error(`Excel del Geoportal: ${err.message}`);
    }
    if (copia.sinPareja) logger.warn?.(`Excel del Geoportal: ${copia.sinPareja} gasolineras sin IDEESS conocido (llevan un id derivado)`);
    delete copia.sinPareja;
    return { ...copia, via: 'excel' };
  };
}
