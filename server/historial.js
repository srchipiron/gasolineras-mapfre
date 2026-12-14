// Histórico propio de precios, guardado junto a la copia en la rama `datos` (ver copia-precios.yml).
//
// La flecha de «sube/baja desde ayer» y la tendencia del precio medio salían de los datos diarios del Ministerio
// (EstacionesTerrestresHist). Cuando esa API cae (diciembre de 2026: semanas caída) no hay nada de días pasados, y
// el Geoportal solo da los precios de ahora. Así que el trabajo de la copia guarda, a cada vuelta:
//  - hoy.json: los precios de hoy de cada gasolinera (la última copia del día);
//  - ayer.json: lo mismo, del día anterior (cuando cambia el día, «hoy» pasa a ser «ayer»);
//  - tendencia.json: la media de cada carburante por provincia de los últimos 31 días (muy pequeño).
// El servidor los usa solo si el Ministerio no responde.

import { dayAverages } from './tendencia.js';
import { fetchJson } from './http.js';
import { DEFAULT_COPIA_URL, USER_AGENT } from './copia.js';

export const DIAS_TENDENCIA = 31;

/** Precios por gasolinera: { id: { carburante: precio } }. */
export function preciosPorId(stations) {
  const out = {};
  for (const s of stations ?? []) if (s?.id && s.prices && Object.keys(s.prices).length) out[s.id] = s.prices;
  return out;
}

/** aaaa-mm-dd menos n días. */
function restarDias(fecha, n) {
  const [y, m, d] = fecha.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d - n)).toISOString().slice(0, 10);
}

/**
 * Añade una copia nueva al histórico.
 * @param {{ hoy?: {date, prices}|null, ayer?: {date, prices}|null, tendencia?: {days: object}|null }} previo
 * @param {{ updatedAt: string, stations: object[] }} copia  updatedAt en hora de Madrid («2026-12-14T09:45:00»)
 * @returns {{ hoy, ayer, tendencia }}
 */
export function actualizarHistorial(previo, copia) {
  const fecha = String(copia?.updatedAt ?? '').slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha) || !copia.stations?.length) throw new Error('La copia no tiene fecha o gasolineras');
  let ayer = previo?.ayer ?? null;
  const hoyPrevio = previo?.hoy ?? null;
  // Copia de un día anterior al que ya tenemos (p. ej. ficheros diarios de ayer): no toca hoy ni ayer.
  if (hoyPrevio?.date && fecha < hoyPrevio.date) {
    return { hoy: hoyPrevio, ayer, tendencia: conMedia(previo?.tendencia, fecha, copia.stations, { soloSiFalta: true }) };
  }
  if (hoyPrevio?.date && hoyPrevio.date < fecha) ayer = hoyPrevio; // ha cambiado el día
  const hoy = { date: fecha, prices: preciosPorId(copia.stations) };
  return { hoy, ayer, tendencia: conMedia(previo?.tendencia, fecha, copia.stations) };
}

function conMedia(tendencia, fecha, stations, { soloSiFalta = false } = {}) {
  const days = { ...(tendencia?.days ?? {}) };
  if (!soloSiFalta || !days[fecha]) days[fecha] = dayAverages(stations);
  const desde = restarDias(Object.keys(days).sort().at(-1), DIAS_TENDENCIA);
  for (const d of Object.keys(days)) if (d < desde) delete days[d];
  return { days: Object.fromEntries(Object.entries(days).sort()) };
}

/**
 * Lector del histórico de la rama `datos` para el servidor (junto a la copia: misma carpeta que `copiaUrl`).
 * `ayer(fecha)` da { date, prices } si el fichero es de esa fecha (si no, falla); `tendencia()` da { days }.
 */
export function createHistorialLoader({ copiaUrl = DEFAULT_COPIA_URL, timeoutMs = 60000, fetchFn = fetchJson } = {}) {
  const base = copiaUrl.slice(0, copiaUrl.lastIndexOf('/') + 1);
  const leer = (nombre) => fetchFn(`${base}${nombre}.json`, { timeoutMs, headers: { 'User-Agent': USER_AGENT } });
  return {
    async ayer(fecha) {
      const d = await leer('ayer');
      if (d?.date !== fecha || !d.prices || typeof d.prices !== 'object') {
        throw new Error(`El histórico de la copia no tiene los precios del ${fecha} (tiene ${d?.date ?? 'nada'})`);
      }
      return d;
    },
    async tendencia() {
      const d = await leer('tendencia');
      if (!d?.days || typeof d.days !== 'object') throw new Error('La tendencia de la copia no es válida');
      return d;
    },
  };
}
