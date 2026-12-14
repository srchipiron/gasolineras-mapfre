// Dónde quedó el mapa la última vez (centro y zoom). Solo en este dispositivo:
// no se sincroniza ni va en la copia de seguridad.

export const VISTA_KEY = 'gm.mapa.vista';

/** Dónde empieza el mapa: donde se quedó la última vez o, la primera, toda España. */
export function vistaInicial(storage = globalThis.localStorage) {
  try {
    const v = JSON.parse(storage?.getItem(VISTA_KEY) ?? 'null');
    if (v && Math.abs(v.lat) <= 90 && Math.abs(v.lon) <= 180 && v.zoom >= 3 && v.zoom <= 19) return [[v.lat, v.lon], v.zoom];
  } catch { /* guardado roto: como la primera vez */ }
  return [[40.2, -3.7], 6];
}
