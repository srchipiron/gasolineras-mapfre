// Copia de los últimos precios buenos, guardada fuera de Render.
//
// Un trabajo de GitHub Actions (`.github/workflows/copia-precios.yml`) descarga los precios del Ministerio cada
// media hora y los publica en la rama `datos` de este repositorio (público, gratis). Si el Ministerio no responde
// y el servidor no tiene nada guardado (Render gratuito borra el disco en cada reinicio), lee esa copia.
// Mismo formato que la caché de disco del servidor: { fecha, updatedAt, fetchedAt, stations }.

import { fetchJson } from './http.js';
import { parseResponse } from './minetur.js';

export const DEFAULT_COPIA_URL = 'https://raw.githubusercontent.com/srchipiron/gasolineras-mapfre/datos/estaciones.json';

// España tiene unas 11 000 gasolineras: con menos de 1 000 la copia está rota, no es una lista de verdad.
export const MIN_ESTACIONES = 1000;

/** Comprueba que una copia tiene la forma esperada y devuelve el mismo objeto. */
export function validateCopia(d, { minStations = MIN_ESTACIONES } = {}) {
  if (!d || typeof d !== 'object') throw new Error('La copia de precios no es válida');
  if (!Array.isArray(d.stations) || d.stations.length < minStations) {
    throw new Error(`La copia de precios tiene muy pocas gasolineras (${d?.stations?.length ?? 0})`);
  }
  if (typeof d.fecha !== 'string' || !d.fecha) throw new Error('La copia de precios no tiene fecha');
  if (!Number.isFinite(Date.parse(d.fetchedAt))) throw new Error('La copia de precios no dice cuándo se descargó');
  const bad = d.stations.find((s) => !s || !s.id || !Number.isFinite(s.lat) || !Number.isFinite(s.lon) || typeof s.prices !== 'object');
  if (bad) throw new Error('La copia de precios tiene gasolineras mal formadas');
  return d;
}

/** Convierte la respuesta en bruto del Ministerio en una copia lista para guardar. */
export function buildCopia(raw, now = new Date(), opts, yaLeido = false) {
  const { fecha, updatedAt, stations } = yaLeido ? raw : parseResponse(raw);
  return validateCopia({ fecha, updatedAt, fetchedAt: now.toISOString(), stations }, opts);
}

/** Función que el almacén llama para leer la copia desde GitHub. */
export function createCopiaLoader({ url = DEFAULT_COPIA_URL, timeoutMs = 60000, minStations } = {}) {
  return async () => ({ ...validateCopia(await fetchJson(url, { timeoutMs }), { minStations }), via: 'github' });
}

/**
 * Varias reservas a la vez (la copia de GitHub, GasolAPP…): devuelve la de precios más recientes entre las que
 * responden. Si no responde ninguna, falla con el error de la primera.
 */
export function newestOf(loaders) {
  return async () => {
    const results = await Promise.allSettled(loaders.map((l) => l()));
    const ok = results.filter((r) => r.status === 'fulfilled').map((r) => r.value);
    if (!ok.length) throw results[0].reason;
    return ok.reduce((a, b) => (Date.parse(b.fetchedAt) > Date.parse(a.fetchedAt) ? b : a));
  };
}
