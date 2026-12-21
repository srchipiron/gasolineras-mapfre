// «¿Has repostado en …?»: al pulsar «Cómo llegar» (Google Maps, Waze, Apple
// Maps o el viaje con parada) se apunta a qué gasolinera ibas. Cuando vuelves
// a la app un rato después, te pregunta una sola vez si quieres apuntar el
// repostaje, con la gasolinera y su precio ya puestos.
// Solo en este dispositivo: no se sincroniza ni va en la copia.

export const IDA_KEY = 'gm.ida.v1';
export const MIN_MS = 3 * 60_000; // antes de 3 min no te ha dado tiempo a llegar
export const MAX_MS = 6 * 3600_000; // pasadas 6 h ya no tiene sentido preguntar

const CAMPOS = ['id', 'brand', 'address', 'locality', 'province', 'postalCode', 'lat', 'lon', 'prices', 'schedule'];

/** Apunta que vas a esa gasolinera (copia lo justo de la estación para la ficha de repostaje). */
export function apuntarIda(storage, st, ahora = Date.now()) {
  if (!st?.id) return null;
  const station = Object.fromEntries(CAMPOS.filter((k) => st[k] != null).map((k) => [k, st[k]]));
  const ida = { at: ahora, station };
  try { storage?.setItem(IDA_KEY, JSON.stringify(ida)); } catch { /* sin espacio o privado */ }
  return ida;
}

export function leerIda(storage) {
  try {
    const v = JSON.parse(storage?.getItem(IDA_KEY) ?? 'null');
    return v?.station?.id && Number.isFinite(v.at) ? v : null;
  } catch {
    return null;
  }
}

export function olvidarIda(storage) {
  try { storage?.removeItem(IDA_KEY); } catch { /* nada */ }
}

const diaLocal = (ms) => {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/**
 * ¿Toca preguntar? Devuelve la gasolinera o null. No pregunta si ha pasado
 * muy poco o demasiado tiempo, ni si ya apuntaste un repostaje en ella ese día.
 */
export function aPreguntar(ida, log = [], ahora = Date.now()) {
  if (!ida) return null;
  const pasado = ahora - ida.at;
  if (pasado < MIN_MS || pasado > MAX_MS) return null;
  const dia = diaLocal(ida.at);
  if (log.some((e) => e.stationId === ida.station.id && e.date >= dia)) return null;
  return ida.station;
}

/** ¿Está ya caducada (para borrarla sin preguntar)? */
export const caducada = (ida, ahora = Date.now()) => !!ida && ahora - ida.at > MAX_MS;
