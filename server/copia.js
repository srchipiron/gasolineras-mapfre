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

// Quién pide los datos (los servidores externos pueden querer saberlo). Sin datos personales.
export const USER_AGENT = 'treboles-app (+https://treboles.onrender.com)';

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
  return async () => ({ ...validateCopia(await fetchJson(url, { timeoutMs, headers: { 'User-Agent': USER_AGENT } }), { minStations }), via: 'github' });
}

/**
 * Reservas por orden cuando el Ministerio no responde. Lo primero es tener ALGO que enseñar ya:
 *  1. la copia de GitHub, de la edad que sea (si es vieja, el almacén sigue probando una fuente en directo en segundo
 *     plano y la sustituye cuando llega; así un arranque en frío no espera minutos a un servidor caído);
 *  2. si no hay copia, la fuente en directo (Geoportal, Excel y, por último, los ficheros GPS, ver firstSuccess).
 * Si no hay ninguna, falla con el motivo de cada una.
 */
export function byPriority({ copia, geoportal }) {
  return async () => {
    let errorCopia = null;
    let errorDirecto = null;
    if (copia) {
      try {
        return await copia();
      } catch (err) {
        errorCopia = err;
      }
    }
    if (geoportal) {
      try {
        return await geoportal();
      } catch (err) {
        errorDirecto = err;
      }
    }
    const motivos = [errorCopia && `copia: ${errorCopia.message}`, errorDirecto && errorDirecto.message].filter(Boolean);
    throw new Error(motivos.join(' · ') || 'No hay ninguna reserva de precios configurada');
  };
}

/**
 * Varias fuentes en directo por orden de preferencia (Geoportal, Excel…): la primera que responde. Si fallan todas,
 * un solo error con el motivo de cada una.
 */
export function firstSuccess(loaders) {
  const lista = loaders.filter(Boolean);
  return async () => {
    const motivos = [];
    for (const load of lista) {
      try {
        return await load();
      } catch (err) {
        motivos.push(err.message);
      }
    }
    throw new Error(motivos.join(' · ') || 'No hay ninguna fuente de precios configurada');
  };
}
