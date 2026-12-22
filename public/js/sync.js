// Sincronizar entre dispositivos con un código (sin cuentas). La lógica está en /shared/sincronizar.js; aquí, lo que
// toca la página: qué se guarda en este navegador, cuándo se sincroniza y qué pasa cuando llegan cambios.

import { KEYS, alGuardar } from './store.js';
import { normalizarCodigo, nuevoCodigo, proyectar, huella, sincronizarUnaVez, crearServidor } from '/shared/sincronizar.js';

const META = 'gm.sync.v1'; // { codigo, ts: { clave: ms }, huellas: { clave: huella }, ultima: iso, error: texto }
// Todo menos la última búsqueda (se vuelve a descargar). El carnet también viaja (cifrado, como lo demás).
export const CLAVES_SYNC = Object.values(KEYS).filter((k) => k !== KEYS.lastNearby);
const ESPERA_MS = 4000; // tras un cambio, se sube a los pocos segundos (varios cambios seguidos van juntos)

const servidor = crearServidor();
let enMarcha = null;
let pendiente = false;
let temporizador = null;
let alTraer = () => location.reload();
// Seguro contra recargas en bucle: como mucho una recarga por sincronización cada 2 minutos.
const RECARGA = 'gm.sync.recarga';
const PAUSA_RECARGA_MS = 2 * 60_000;
function puedeRecargar(ahora = Date.now()) {
  try {
    const ultima = Number(sessionStorage.getItem(RECARGA)) || 0;
    if (ahora - ultima < PAUSA_RECARGA_MS) return false;
    sessionStorage.setItem(RECARGA, String(ahora));
  } catch { /* sin sessionStorage: se recarga */ }
  return true;
}
let alEstado = () => {};

function leerMeta() {
  try {
    return JSON.parse(localStorage.getItem(META)) ?? {};
  } catch {
    return {};
  }
}
function guardarMeta(m) {
  try { localStorage.setItem(META, JSON.stringify(m)); } catch { /* sin espacio: se reintenta en la próxima */ }
}

const leerClave = (k) => {
  try {
    const v = localStorage.getItem(k);
    return v == null ? null : JSON.parse(v);
  } catch {
    return null;
  }
};

/** Estado para la pantalla de Ajustes. */
export function estadoSync() {
  const m = leerMeta();
  return { codigo: m.codigo ?? null, ultima: m.ultima ?? null, error: m.error ?? null, enMarcha: !!enMarcha };
}

/** Apunta la hora de cambio de los datos que han cambiado desde la última vez (también los cambiados por fuera). */
function apuntarCambios(meta, ahora = Date.now()) {
  meta.ts ??= {};
  meta.huellas ??= {};
  let hay = false;
  for (const k of CLAVES_SYNC) {
    const valor = leerClave(k);
    const h = huella(proyectar(k, valor, KEYS.settings));
    if (meta.huellas[k] !== h) {
      // Un dato que nunca se había sincronizado y aquí está vacío (el carnet, la primera vez) no es un cambio:
      // con fecha 0 no pisa lo que haya en el otro dispositivo.
      const nuevoYVacio = !(k in meta.huellas) && valor == null;
      meta.huellas[k] = h;
      meta.ts[k] = nuevoYVacio ? 0 : ahora;
      hay ||= !nuevoYVacio;
    }
  }
  return hay;
}

/** Escribe aquí lo que llega de otro dispositivo, sin tocar los ajustes propios de este. */
function aplicar(meta, traer, data, ts) {
  for (const k of traer) {
    let v = data[k];
    if (k === KEYS.settings && v && typeof v === 'object') {
      const aqui = leerClave(k) ?? {};
      v = { ...v, lastLocation: aqui.lastLocation ?? null, installDismissed: aqui.installDismissed ?? false };
    }
    if (v == null) localStorage.removeItem(k);
    else localStorage.setItem(k, JSON.stringify(v));
    meta.ts[k] = ts[k];
    meta.huellas[k] = huella(proyectar(k, v, KEYS.settings));
  }
}

/** Una sincronización (si ya hay una en marcha, se encadena otra al acabar). Devuelve si han llegado cambios. */
export function sincronizarAhora() {
  if (enMarcha) {
    pendiente = true;
    return enMarcha;
  }
  const meta = leerMeta();
  if (!meta.codigo) return Promise.resolve(false);
  enMarcha = (async () => {
    apuntarCambios(meta);
    const data = {};
    for (const k of CLAVES_SYNC) if (k in meta.ts) data[k] = proyectar(k, leerClave(k), KEYS.settings);
    alEstado();
    try {
      const r = await sincronizarUnaVez({ codigo: meta.codigo, local: { data, ts: meta.ts }, servidor });
      const fresca = leerMeta(); // por si se ha desvinculado mientras tanto
      if (fresca.codigo !== meta.codigo) return false;
      // Solo lo que esta versión conoce: un dato que trae otra versión más nueva (p. ej. el carnet en la 1.34)
      // se deja tal cual en el servidor; si se «trajera», se recargaría la página en cada sincronización.
      const traer = r.traer.filter((k) => CLAVES_SYNC.includes(k));
      aplicar(meta, traer, r.data, r.ts);
      meta.ultima = new Date().toISOString();
      meta.error = null;
      guardarMeta(meta);
      return traer.length > 0;
    } catch (err) {
      meta.error = navigator.onLine === false ? 'Sin conexión: se sincroniza al volver la cobertura' : err.message;
      guardarMeta(meta);
      return false;
    }
  })().then((traido) => {
    enMarcha = null;
    alEstado();
    if (traido) alTraer({ recargar: puedeRecargar() });
    else if (pendiente) {
      pendiente = false;
      sincronizarAhora();
    }
    return traido;
  });
  return enMarcha;
}

function programar() {
  clearTimeout(temporizador);
  temporizador = setTimeout(sincronizarAhora, ESPERA_MS);
}

/** Primer dispositivo: crea un código nuevo y sube lo que hay aquí. */
export function crearCodigo() {
  const meta = { codigo: nuevoCodigo(), ts: {}, huellas: {} };
  apuntarCambios(meta); // todo lo de aquí cuenta como «cambiado ahora»: se sube
  guardarMeta(meta);
  sincronizarAhora();
  return meta.codigo;
}

/**
 * Otro dispositivo: se une a un código que ya existe. Lo de aquí cuenta como más viejo que lo guardado (gana lo del
 * otro dispositivo); lo que no esté guardado allí se sube.
 * @returns {string|null} el código normalizado, o null si no es válido
 */
export function vincular(texto) {
  const codigo = normalizarCodigo(texto);
  if (!codigo) return null;
  const meta = { codigo, ts: {}, huellas: {} };
  apuntarCambios(meta, 1); // hora 1 (1970): cualquier dato guardado en el servidor gana
  guardarMeta(meta);
  sincronizarAhora();
  return codigo;
}

/** Este dispositivo deja de sincronizar (sus datos se quedan; los del servidor, también). */
export function desvincular() {
  try { localStorage.removeItem(META); } catch { /* nada */ }
  alEstado();
}

/** Enlace para abrir en el otro dispositivo (el código va tras «#», que no se manda a ningún servidor). */
export const enlaceDe = (codigo) => `${location.origin}/#sync=${encodeURIComponent(codigo)}`;

/**
 * Arranca: sincroniza al abrir, al volver a la app, al recuperar la conexión y a los pocos segundos de cada cambio.
 * Si la dirección trae «#sync=CÓDIGO», pregunta si vincular este dispositivo.
 */
export function iniciarSync({ onTraer, onEstado, confirmar = (t) => confirm(t) } = {}) {
  if (onTraer) alTraer = onTraer;
  if (onEstado) alEstado = onEstado;
  const m = /#sync=([^&]+)/.exec(location.hash);
  if (m) {
    history.replaceState(null, '', location.pathname + location.search);
    const codigo = normalizarCodigo(decodeURIComponent(m[1]));
    const actual = leerMeta().codigo;
    if (codigo && codigo !== actual && confirmar(`¿Sincronizar este dispositivo con el código ${codigo}?\n\nSe traerán los datos guardados con ese código (favoritas, repostajes, vehículos, ajustes…) y sustituirán a los de aquí.\n\nOjo: quien tenga ese código verá tus datos, carnet incluido. Acepta solo si el enlace es tuyo (de tu otro móvil o tu PC).`)) {
      vincular(codigo);
    }
  }
  alGuardar((k) => {
    if (CLAVES_SYNC.includes(k) && leerMeta().codigo) programar();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') sincronizarAhora();
  });
  addEventListener('online', () => sincronizarAhora());
  sincronizarAhora();
}
