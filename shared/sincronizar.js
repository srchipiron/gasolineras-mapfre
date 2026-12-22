// Sincronizar los datos de la app entre dispositivos (móvil, PC…) con un código, sin cuentas ni registro.
//
// El código (16 letras y números, p. ej. «K7QM-2XRA-9TPB-HC4N») es lo único que hace falta. En el navegador se convierte en:
//  - un id (SHA-256), con el que se guarda y se pide el bloque en el servidor;
//  - una clave AES-256 (PBKDF2), con la que se cifra el bloque antes de salir del dispositivo.
// El servidor (Supabase, proyecto «treboles») solo ve el id y datos cifrados: sin el código no se puede leer nada.
//
// Cada dato (ajustes, favoritas, repostajes…) lleva la hora de su último cambio y gana el más reciente. Los ajustes
// propios de cada dispositivo (última ubicación, aviso de instalar cerrado) no se sincronizan.
// Todo esto es lógica pura (sirve en el navegador y en las pruebas de Node); la parte de la página está en
// public/js/sync.js.

export const SYNC_URL = 'https://vbbgtdbsvrzvxubmvfwo.supabase.co/rest/v1/rpc';
// Clave pública de Supabase (hecha para ir en la web): solo deja usar las dos funciones de sincronizar.
export const SYNC_API_KEY = 'sb_publishable_JQod-tymtRkZ7a022LzMOg_qrliZTlg';

// Sin 0/O ni 1/I/L, para que se pueda dictar y copiar a mano sin dudas. 31 símbolos × 16 ≈ 79 bits.
const ALFABETO = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
const LARGO = 16;
const SAL = 'treboles-sync-v1';
const VUELTAS = 150_000;

/** Listas que se juntan por id (repostajes, favoritas y rutas propias) y dónde va lo borrado de cada una (ver public/js/store.js). */
export const UNIONES = {
  'gm.log.v1': 'gm.log.borrados.v1',
  'gm.favorites.v1': 'gm.favorites.borrados.v1',
  'gm.tracks.v1': 'gm.tracks.borrados.v1',
};

/** Ajustes que son de cada dispositivo y no viajan. */
export const AJUSTES_DEL_DISPOSITIVO = ['lastLocation', 'installDismissed'];

/** Código nuevo, aleatorio, con guiones cada 4. */
export function nuevoCodigo(azar = globalThis.crypto.getRandomValues(new Uint8Array(LARGO))) {
  let c = '';
  for (let i = 0; i < LARGO; i++) c += ALFABETO[azar[i] % ALFABETO.length];
  return formatearCodigo(c);
}

/** «k7qm 2xra-9tpb hc4n» → «K7QM-2XRA-9TPB-HC4N»; null si no es un código válido. */
export function normalizarCodigo(texto) {
  const limpio = String(texto ?? '').toUpperCase().replace(/[^0-9A-Z]/g, '');
  if (limpio.length !== LARGO || [...limpio].some((ch) => !ALFABETO.includes(ch))) return null;
  return formatearCodigo(limpio);
}

const formatearCodigo = (c) => c.match(/.{4}/g).join('-');

const texto = (s) => new TextEncoder().encode(s);
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
const aBase64 = (bytes) => {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
};
const deBase64 = (b64) => Uint8Array.from(atob(b64), (ch) => ch.charCodeAt(0));

/** Id del servidor y clave de cifrado de un código (ya normalizado). */
export async function derivar(codigo) {
  const subtle = globalThis.crypto.subtle;
  const id = hex(await subtle.digest('SHA-256', texto(`treboles-sync-id:${codigo}`)));
  const base = await subtle.importKey('raw', texto(codigo), 'PBKDF2', false, ['deriveKey']);
  const clave = await subtle.deriveKey(
    { name: 'PBKDF2', salt: texto(SAL), iterations: VUELTAS, hash: 'SHA-256' },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
  return { id, clave };
}

/** Cifra un objeto: base64 de (12 bytes de iv + texto cifrado). */
export async function cifrar(obj, clave) {
  const iv = globalThis.crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await globalThis.crypto.subtle.encrypt({ name: 'AES-GCM', iv }, clave, texto(JSON.stringify(obj))));
  const out = new Uint8Array(iv.length + ct.length);
  out.set(iv);
  out.set(ct, iv.length);
  return aBase64(out);
}

/** Descifra lo que hizo `cifrar`. Falla si la clave no es la buena o el bloque está tocado. */
export async function descifrar(b64, clave) {
  const bytes = deBase64(b64);
  const plano = await globalThis.crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes.subarray(0, 12) }, clave, bytes.subarray(12));
  return JSON.parse(new TextDecoder().decode(plano));
}

/** Lo que viaja de cada dato: de los ajustes se quitan los del dispositivo. */
export function proyectar(clave, valor, claveAjustes) {
  if (clave !== claveAjustes || !valor || typeof valor !== 'object') return valor;
  const copia = { ...valor };
  for (const k of AJUSTES_DEL_DISPOSITIVO) delete copia[k];
  return copia;
}

/** Huella corta de un valor (para saber si ha cambiado sin guardar otra copia). FNV-1a de 32 bits. */
export function huella(valor) {
  const s = JSON.stringify(valor ?? null);
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16);
}

/**
 * Junta lo de este dispositivo con lo guardado en el servidor: de cada dato gana el cambiado más tarde.
 * @param {{ data: object, ts: object }} local  datos y hora (ms) del último cambio de cada uno aquí
 * @param {{ data: object, ts: object } | null} remoto lo del servidor (null si aún no hay nada)
 * @returns {{ data, ts, traer: string[], subir: boolean }} `traer`: claves que hay que escribir aquí; `subir`: si
 *   el servidor necesita la versión nueva.
 */
export function mezclar(local, remoto, { uniones = {} } = {}) {
  const data = {};
  const ts = {};
  const traer = [];
  let subir = !remoto;
  const claves = new Set([...Object.keys(local.data ?? {}), ...Object.keys(remoto?.data ?? {})]);
  // Listas que se juntan en vez de pisarse (los repostajes): si los dos dispositivos han apuntado algo, se quedan
  // los dos. Lo borrado viaja en su lista de borrados para que no reaparezca.
  const juntas = juntarListas(local, remoto, uniones);
  for (const [k, v] of Object.entries(juntas)) {
    claves.delete(k);
    data[k] = v;
    ts[k] = Math.max(local.ts?.[k] ?? 0, remoto?.ts?.[k] ?? 0);
    const igual = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
    if (!igual(v, local.data?.[k])) traer.push(k);
    if (!igual(v, remoto?.data?.[k])) subir = true;
  }
  for (const k of claves) {
    const tl = local.ts?.[k] ?? 0;
    const tr = remoto?.ts?.[k] ?? 0;
    const hayLocal = local.data && k in local.data;
    const hayRemoto = remoto?.data && k in remoto.data;
    if (hayRemoto && (tr > tl || !hayLocal)) {
      data[k] = remoto.data[k];
      ts[k] = tr;
      traer.push(k);
    } else if (hayLocal) {
      data[k] = local.data[k];
      ts[k] = tl;
      if (tl > tr || !hayRemoto) subir = true;
    }
  }
  return { data, ts, traer, subir };
}

/**
 * Lista de borrados: ids sueltos (borrado para siempre, como los repostajes de antes) o { id, at } (hora del borrado,
 * para que una favorita que vuelves a añadir después no se quede borrada).
 */
export function horaDeBorrado(lista) {
  const out = new Map();
  for (const b of Array.isArray(lista) ? lista : []) {
    const id = typeof b === 'object' && b ? b.id : b;
    if (id == null) continue;
    const at = typeof b === 'object' && b ? Number(b.at) || 0 : Infinity;
    out.set(id, Math.max(out.get(id) ?? -Infinity, at));
  }
  return out;
}

/** Hora en que se añadió un elemento (favorita, ruta…), si la lleva. */
const horaDeAlta = (e) => Number(e?.at) || Date.parse(e?.addedAt ?? '') || 0;

/**
 * Junta por `id` las listas de `uniones` ({ clave: claveDeBorrados }) cuando las dos partes tienen una. Para el mismo
 * id gana la versión del lado cambiado más tarde; lo borrado en cualquiera de los dos (unión de las listas de
 * borrados) se quita, salvo que se volviera a añadir después de borrarlo. Se respeta el orden del lado más reciente;
 * los repostajes (con fecha), de más nuevo a más viejo.
 */
function juntarListas(local, remoto, uniones) {
  const out = {};
  if (!remoto) return out;
  for (const [k, kb] of Object.entries(uniones)) {
    const L = local.data?.[k];
    const R = remoto.data?.[k];
    if (!Array.isArray(L) || !Array.isArray(R)) continue; // falta en un lado: gana el más reciente, como siempre
    const borrados = [...(Array.isArray(local.data?.[kb]) ? local.data[kb] : []), ...(Array.isArray(remoto.data?.[kb]) ? remoto.data[kb] : [])];
    const fuera = horaDeBorrado(borrados);
    const localGana = (local.ts?.[k] ?? 0) >= (remoto.ts?.[k] ?? 0);
    const [nuevo, viejo] = localGana ? [L, R] : [R, L];
    const ids = new Set(nuevo.map((e) => e?.id).filter((id) => id != null));
    let junta = [...nuevo, ...viejo.filter((e) => e?.id != null && !ids.has(e.id))]
      .filter((e) => e?.id == null || !fuera.has(e.id) || horaDeAlta(e) > fuera.get(e.id));
    if (junta.length && junta.every((e) => typeof e?.date === 'string')) {
      junta = junta.sort((a, b) => b.date.localeCompare(a.date));
    }
    out[k] = junta;
    if (borrados.length) {
      // Sin repetidos (cada id con su hora más tardía); como mucho los 500 últimos.
      out[kb] = [...fuera].map(([id, at]) => (at === Infinity ? id : { id, at })).slice(-500);
    }
  }
  return out;
}

/** Cliente del servidor de sincronización (dos funciones de Supabase). `fetchFn` se cambia en las pruebas. */
export function crearServidor({ url = SYNC_URL, apiKey = SYNC_API_KEY, fetchFn = (...a) => fetch(...a) } = {}) {
  async function rpc(nombre, cuerpo) {
    const r = await fetchFn(`${url}/${nombre}`, {
      method: 'POST',
      headers: { apikey: apiKey, Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(cuerpo),
    });
    if (!r.ok) throw new Error(`El servidor de sincronizar respondió ${r.status}`);
    return r.json();
  }
  return {
    /** Bloque cifrado guardado para ese id, o null. */
    async leer(id) {
      const filas = await rpc('sync_get', { p_id: id });
      return filas?.[0]?.blob ?? null;
    },
    async guardar(id, blob) {
      return rpc('sync_put', { p_id: id, p_blob: blob });
    },
  };
}

/**
 * Una vuelta de sincronización.
 * @param {object} o
 * @param {string} o.codigo
 * @param {{ data: object, ts: object }} o.local
 * @param {{ leer, guardar }} o.servidor
 * @returns {Promise<{ traer: string[], data: object, ts: object, subido: boolean }>}
 */
export async function sincronizarUnaVez({ codigo, local, servidor, uniones = UNIONES }) {
  const { id, clave } = await derivar(codigo);
  const blob = await servidor.leer(id);
  let remoto = null;
  if (blob) {
    try {
      remoto = await descifrar(blob, clave);
    } catch {
      throw new Error('No se pueden leer los datos guardados con este código');
    }
  }
  const m = mezclar(local, remoto, { uniones });
  if (m.subir) await servidor.guardar(id, await cifrar({ v: 1, guardado: new Date().toISOString(), data: m.data, ts: m.ts }, clave));
  return { traer: m.traer, data: m.data, ts: m.ts, subido: m.subir };
}
