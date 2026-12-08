// Segunda reserva de precios: el servidor de GasolAPP (universodrago.com/gasolapp).
// Su autor nos ha dado permiso para usarlo (7/12/2026) cuando el Ministerio no responde. Es una API suya, sin
// documentar: puede cambiar sin avisar, por eso solo se usa de reserva y todo lo que llega se valida.
// Formato: { updatedAt: "2026-12-08T00:07:00Z", stations: [{ id, b, a, t, p, cp, la, lo, h, pr: { g95: 1399 } }] }
// con los precios en milésimas de euro y la provincia con su código INE.

import { fetchJson } from './http.js';
import { parseResponse } from './minetur.js';
import { buildCopia, USER_AGENT } from './copia.js';
import { FUEL_BY_KEY } from '../shared/fuels.js';
import { provinciaName } from '../shared/provincias.js';

export const DEFAULT_GASOLAPP_URL = 'https://universodrago.com/api/gasolapp/es/stations';

// Clave de GasolAPP -> clave de la app. Solo las que se saben seguro: las demás (e10, gre, bet, h2) se ignoran
// antes que poner un precio en un carburante equivocado.
export const GASOLAPP_FUELS = {
  g95: 'g95e5', goa: 'gasoleoA', gob: 'gasoleoB', gop: 'gasoleoP', g98: 'g98e5', g95p: 'g95e5p',
  adb: 'adblue', glp: 'glp', hvo: 'dieselRenovable', gnc: 'gnc', gnl: 'gnl', bdi: 'biodiesel',
};

/** "2026-12-08T00:07:00Z" -> "08/12/2026 01:07:00" (hora peninsular, como publica el Ministerio). */
export function fechaMinetur(iso) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
    }).formatToParts(new Date(iso)).map((x) => [x.type, x.value]),
  );
  return `${p.day}/${p.month}/${p.year} ${p.hour}:${p.minute}:${p.second}`;
}

/** Convierte la lista de GasolAPP en una copia con el formato de la caché (ver copia.js). */
export function convertGasolapp(json, opts) {
  const when = new Date(json?.updatedAt);
  if (!Number.isFinite(when.getTime())) throw new Error('GasolAPP no dice cuándo actualizó los precios');
  if (!Array.isArray(json.stations)) throw new Error('Formato inesperado de GasolAPP: faltan las gasolineras');
  // Se rehace como respuesta del Ministerio para pasar por el mismo lector (coordenadas, mayúsculas, etc.).
  const lista = json.stations.map((s) => {
    const raw = {
      IDEESS: s.id, 'Rótulo': s.b, 'Dirección': s.a, Localidad: s.t, Municipio: s.t, Provincia: provinciaName(s.p),
      IDProvincia: s.p, 'C.P.': s.cp, Latitud: String(s.la), 'Longitud (WGS84)': String(s.lo), Horario: s.h,
    };
    for (const [k, v] of Object.entries(s.pr ?? {})) {
      const key = GASOLAPP_FUELS[k];
      if (key && Number.isFinite(v) && v > 0) raw[FUEL_BY_KEY[key].field] = String(v / 1000);
    }
    return raw;
  });
  const parsed = parseResponse({ Fecha: fechaMinetur(when), ResultadoConsulta: 'OK', ListaEESSPrecio: lista });
  // Solo con precio: una gasolinera sin ninguno no sirve para comparar.
  parsed.stations = parsed.stations.filter((st) => Object.keys(st.prices).length);
  return buildCopia({ ...parsed }, when, opts, true);
}

/** Función que el almacén llama para leer los precios de GasolAPP. */
export function createGasolappLoader({ url = DEFAULT_GASOLAPP_URL, timeoutMs = 60000, minStations } = {}) {
  return async () => ({ ...convertGasolapp(await fetchJson(url, { timeoutMs, headers: { 'User-Agent': USER_AGENT } }), { minStations }), via: 'gasolapp' });
}
