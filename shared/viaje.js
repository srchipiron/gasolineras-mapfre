// El viaje entero en Google Maps: hasta el destino de la ruta, pasando por las
// gasolineras elegidas (la aconsejada o las paradas del plan). Sin origen: Google
// sale de donde estés, que es lo que quieres al arrancar el coche o la moto.

/** Google Maps solo admite unas pocas paradas en el enlace; con más, las ignora o no abre. */
export const MAX_PARADAS = 9;

const punto = ([lat, lon]) => `${Number(lat).toFixed(5)},${Number(lon).toFixed(5)}`;

/**
 * Enlace a Google Maps para ir al final de `polyline` ([[lat, lon], …]) parando
 * en `paradas` ([{ lat, lon }], en el orden del viaje). null si no hay ruta.
 */
export function enlaceViaje(polyline, paradas = []) {
  if (!Array.isArray(polyline) || polyline.length < 2) return null;
  const destino = polyline[polyline.length - 1];
  const p = new URLSearchParams({ api: '1', destination: punto(destino), travelmode: 'driving' });
  const vias = paradas
    .filter((s) => Number.isFinite(Number(s?.lat)) && Number.isFinite(Number(s?.lon)))
    .slice(0, MAX_PARADAS)
    .map((s) => punto([s.lat, s.lon]));
  if (vias.length) p.set('waypoints', vias.join('|'));
  return `https://www.google.com/maps/dir/?${p}`;
}
