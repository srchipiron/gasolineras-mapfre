// Destinos recientes de la pestaña Ruta: los 5 últimos, para repetir un viaje
// con un toque. Solo en este dispositivo (no se sincroniza ni va en la copia).

export const RECIENTES_KEY = 'gm.rutas.recientes';
export const MAX_RECIENTES = 5;

/** Lista guardada (lo más reciente primero); [] si no hay o está rota. */
export function leerRecientes(storage = globalThis.localStorage) {
  try {
    const v = JSON.parse(storage?.getItem(RECIENTES_KEY) ?? '[]');
    return Array.isArray(v) ? v.filter((d) => typeof d?.texto === 'string' && d.texto.trim()) : [];
  } catch {
    return [];
  }
}

/** Apunta un destino buscado: arriba del todo, sin repetir (da igual mayúsculas) y como mucho MAX_RECIENTES. */
export function apuntarReciente(texto, etiqueta = null, storage = globalThis.localStorage) {
  const t = String(texto ?? '').trim();
  if (!t) return leerRecientes(storage);
  const clave = t.toLocaleLowerCase('es');
  const lista = [{ texto: t, etiqueta: etiqueta || t }, ...leerRecientes(storage).filter((d) => d.texto.toLocaleLowerCase('es') !== clave)]
    .slice(0, MAX_RECIENTES);
  try { storage?.setItem(RECIENTES_KEY, JSON.stringify(lista)); } catch { /* sin espacio o privado */ }
  return lista;
}

/** Quita uno (por su texto). */
export function quitarReciente(texto, storage = globalThis.localStorage) {
  const lista = leerRecientes(storage).filter((d) => d.texto !== texto);
  try { storage?.setItem(RECIENTES_KEY, JSON.stringify(lista)); } catch { /* nada */ }
  return lista;
}
