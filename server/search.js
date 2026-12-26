// Búsquedas espaciales sobre la lista de estaciones.

import { bboxOfPolyline, inBbox, cumulativeKm, distanceToPolyline } from '../shared/geo.js';
import { precioDe } from '../shared/fuels.js';

function passes(st, { fuel, publicOnly }) {
  if (fuel && precioDe(st.prices, fuel) == null) return false;
  if (publicOnly && st.saleType === 'R') return false;
  return true;
}

const TRAMO_KM = 50;

/**
 * Deja `limit` estaciones sin perder el final del viaje: por turnos, la más barata que quede de cada tramo de 50 km.
 * Un tramo con pocas las conserva todas; el recorte sale de los tramos con muchas, y de las caras.
 */
function repartir(estaciones, limit, fuel) {
  if (estaciones.length <= limit) return estaciones;
  const valor = (s) => (fuel ? precioDe(s.prices, fuel) : s.offRouteKm);
  const tramos = new Map();
  for (const st of estaciones) {
    const k = Math.floor(st.alongKm / TRAMO_KM);
    if (!tramos.has(k)) tramos.set(k, []);
    tramos.get(k).push(st);
  }
  const colas = [...tramos.values()].map((t) => t.sort((a, b) => valor(a) - valor(b) || a.offRouteKm - b.offRouteKm));
  const out = [];
  for (let turno = 0; out.length < limit; turno++) {
    for (const cola of colas) if (cola[turno] && out.length < limit) out.push(cola[turno]);
  }
  return out;
}

// La búsqueda «cerca de» está en shared/ porque el móvil también la hace (copia de GitHub).
export { nearby } from '../shared/cerca.js';

/**
 * Estaciones a menos de `corridorKm` de una ruta [[lat, lon], ...].
 * Añade `offRouteKm` (distancia a la ruta) y `alongKm` (km desde el origen).
 * Si hay más de `limit`, se reparten por todo el viaje (ver `repartir`).
 */
export function alongRoute(stations, polyline, { corridorKm = 2, fuel, publicOnly = false, limit = 600 } = {}) {
  if (!polyline?.length) return [];
  const box = bboxOfPolyline(polyline, corridorKm);
  const cum = cumulativeKm(polyline);
  const out = [];
  for (const st of stations) {
    if (!inBbox(st.lat, st.lon, box) || !passes(st, { fuel, publicOnly })) continue;
    const { distanceKm, alongKm } = distanceToPolyline(st.lat, st.lon, polyline, cum);
    if (distanceKm <= corridorKm) {
      out.push({ ...st, offRouteKm: round(distanceKm, 3), alongKm: round(alongKm, 2) });
    }
  }
  return repartir(out, limit, fuel).sort((a, b) => a.alongKm - b.alongKm);
}

function round(n, d) {
  const f = 10 ** d;
  return Math.round(n * f) / f;
}
