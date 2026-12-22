// Persistencia local (en el navegador): ajustes, favoritas y repostajes.

import { limpiarDescuentos } from '/shared/descuentos.js';
import { cloneProgram, emptyOfficial, migrateProgram } from '/shared/treboles.js';
import { ensureVehicles } from '/shared/vehiculos.js';
import { A_PRINCIPAL } from '/shared/fuels.js';

export const KEYS = {
  settings: 'gm.settings.v1',
  favorites: 'gm.favorites.v1',
  log: 'gm.log.v1',
  // ids de repostajes borrados: para que la sincronización no los traiga de vuelta desde otro dispositivo.
  logBorrados: 'gm.log.borrados.v1',
  favBorrados: 'gm.favorites.borrados.v1',
  tracksBorrados: 'gm.tracks.borrados.v1',
  official: 'gm.official.v1',
  notes: 'gm.notes.v1',
  card: 'gm.card.v1',
  lastNearby: 'gm.lastNearby.v1',
  tracks: 'gm.tracks.v1',
};

const esObjeto = (v) => !!v && typeof v === 'object' && !Array.isArray(v);

/**
 * Lee un dato guardado. Si no tiene la forma esperada (una lista donde debía haber una lista, un objeto donde
 * debía haber un objeto…), se usa `fallback`: una copia de seguridad o una sincronización con un dato roto
 * dejaba la app sin funcionar hasta borrar los datos (auditoría 22/12).
 */
function read(key, fallback) {
  try {
    const v = localStorage.getItem(key);
    if (!v) return fallback;
    const x = JSON.parse(v);
    if (Array.isArray(fallback)) return Array.isArray(x) ? x : fallback;
    if (esObjeto(fallback)) return esObjeto(x) ? x : fallback;
    return x ?? fallback;
  } catch {
    return fallback;
  }
}

/** Solo los elementos de una lista que son objetos y cumplen `ok` (un `null` suelto rompía la app). */
const limpios = (lista, ok = () => true) => lista.filter((e) => esObjeto(e) && ok(e));

// Quien quiera enterarse de cada cambio guardado (la sincronización entre dispositivos, ver sync.js).
const oyentes = new Set();
export function alGuardar(fn) {
  oyentes.add(fn);
  return () => oyentes.delete(fn);
}
function avisar(key, value) {
  for (const fn of oyentes) {
    try { fn(key, value); } catch { /* un oyente no rompe el guardado */ }
  }
}

function write(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    return false;
  }
  avisar(key, value);
  return true;
}

export const DEFAULT_SETTINGS = {
  fuel: 'gasoleoA',
  radiusKm: 10,
  sort: 'total',
  // «Mejor precio» (pagas tú) o «Más tréboles» (paga un tercero y los
  // tréboles son tuyos). Ver shared/modo.js.
  mode: 'personal',
  companySort: 'treboles',
  companyRouteSort: 'treboles',
  vehicleByMode: {}, // { personal: idVehículo, company: idVehículo }
  onlyMapfre: false, // por defecto se ven todas; «Solo Club MAPFRE» deja solo las del filtro
  officialFilter: 'all', // 'all' | 'colaboradora' | 'repsol', como el mapa oficial
  openNow: false,
  hideRestricted: true,
  litres: 40,
  consumption: 6.5,
  corridorKm: 2,
  fuelLeft: null, // litros que te quedan (ruta: hasta dónde llegas)
  rideKmh: 60, // velocidad media en tus tracks (hora de paso por las gasolineras)
  routeSort: 'total',
  program: cloneProgram(),
  overrides: {}, // { idEstacion: 'in' | 'out' }
  markMode: false, // botón rápido para marcar adheridas en la lista
  settingsVersion: 6,
  vehicles: [], // perfiles de vehículo (ver shared/vehiculos.js)
  vehicleId: null,
  lastLocation: null, // { lat, lon, label }
  installDismissed: false, // aviso de «Instalar la app» cerrado
  hiddenBrands: [], // marcas que no quieres ver (brandId de shared/marcas.js)
  descuentosMarca: [], // tus descuentos por marca: [{ marca: 'Alcampo', cts: 3 }] (shared/descuentos.js)
};

export function loadSettings() {
  const saved = read(KEYS.settings, {});
  // Lo que debe ser una lista o un objeto y no lo es, vuelve al valor de fábrica.
  for (const [k, v] of Object.entries(DEFAULT_SETTINGS)) {
    if (!(k in saved)) continue;
    if (Array.isArray(v) && !Array.isArray(saved[k])) delete saved[k];
    else if (esObjeto(v) && k !== 'program' && !esObjeto(saved[k])) delete saved[k];
  }
  if (Array.isArray(saved.vehicles)) saved.vehicles = limpios(saved.vehicles, (v) => v.id != null);
  if (Array.isArray(saved.descuentosMarca)) saved.descuentosMarca = limpiarDescuentos(saved.descuentosMarca);
  const s = ensureVehicles({
    ...structuredClone(DEFAULT_SETTINGS),
    ...saved,
    program: migrateProgram(esObjeto(saved.program) ? saved.program : undefined),
    overrides: saved.overrides ?? {},
  });
  // Versión 3: por defecto se ven todas las gasolineras (las adheridas, marcadas)
  // para comparar con las más baratas sin tréboles (Alcampo, Petroprix…).
  if ((saved.settingsVersion ?? 1) < 3) {
    s.onlyMapfre = false;
    s.settingsVersion = 3;
  }
  // Versión 4: la lista se ordena por lo mejor para ti (coste real en tu
  // coche, tréboles en el de «Más tréboles»), igual que la gasolinera aconsejada.
  if (s.settingsVersion < 4) {
    s.sort = 'total';
    s.routeSort = 'total';
    s.companySort = 'treboles';
    s.companyRouteSort = 'treboles';
    s.settingsVersion = 4;
  }
  // Versiones 5 y 6: solo diésel y «gasolina» (la 95 o la 98, la más barata). Lo parecido pasa a ellos (98 E10 →
  // gasolina, diésel premium → diésel…); el GLP, el GNC y demás se respetan.
  if (s.settingsVersion < 6) {
    if (A_PRINCIPAL[s.fuel]) s.fuel = A_PRINCIPAL[s.fuel];
    for (const v of s.vehicles ?? []) if (A_PRINCIPAL[v?.fuel]) v.fuel = A_PRINCIPAL[v.fuel];
    s.settingsVersion = 6;
  }
  return s;
}

export const saveSettings = (s) => write(KEYS.settings, s);

export function resetSettings(current) {
  const s = structuredClone(DEFAULT_SETTINGS);
  s.lastLocation = current?.lastLocation ?? null;
  // Se conservan tus vehículos.
  s.vehicles = current?.vehicles ?? [];
  s.vehicleId = current?.vehicleId ?? null;
  s.mode = current?.mode ?? 'personal';
  s.vehicleByMode = current?.vehicleByMode ?? {};
  ensureVehicles(s);
  const v = s.vehicles.find((x) => x.id === s.vehicleId);
  if (v) Object.assign(s, { fuel: v.fuel, litres: v.litres, consumption: v.consumption });
  saveSettings(s);
  return s;
}

// ---- Lista oficial importada en este dispositivo ----
export function loadLocalOfficial() {
  const o = read(KEYS.official, emptyOfficial());
  return esObjeto(o.stations) ? o : emptyOfficial();
}
export const saveLocalOfficial = (o) => write(KEYS.official, o);

// ---- Tu experiencia en cada gasolinera ----
// { idEstacion: { verdict: 'ok' | 'ko' | null, note: '', date: 'aaaa-mm-dd' } }
export const loadNotes = () => read(KEYS.notes, {});
export const saveNotes = (n) => write(KEYS.notes, n);

// ---- Carnet de socio (solo en este dispositivo) ----
export const loadCard = () => { const c = read(KEYS.card, null); return esObjeto(c) ? c : null; };
export function saveCard(card) {
  if (!card) {
    try { localStorage.removeItem(KEYS.card); } catch { /* nada */ }
    avisar(KEYS.card, null);
    return true;
  }
  return write(KEYS.card, card);
}

// ---- Última búsqueda (para enseñarla al momento al abrir la app) ----
export const loadLastNearby = () => read(KEYS.lastNearby, null);
export function saveLastNearby(entry) {
  const text = JSON.stringify(entry);
  if (text.length > 2_000_000) return false; // búsquedas enormes: no se guardan
  try {
    localStorage.setItem(KEYS.lastNearby, text);
    return true;
  } catch {
    return false;
  }
}

// ---- Favoritas ----
export const loadFavorites = () => limpios(read(KEYS.favorites, []), (f) => f.id != null);
export const saveFavorites = (f) => write(KEYS.favorites, f);

export function isFavorite(favs, id) {
  return favs.some((f) => f.id === id);
}

export function toggleFavorite(favs, st) {
  const next = isFavorite(favs, st.id)
    ? favs.filter((f) => f.id !== st.id)
    : [...favs, { id: st.id, brand: st.brand, address: st.address, locality: st.locality, target: null, at: Date.now() }];
  if (next.length < favs.length) recordarBorrado(st.id, KEYS.favBorrados);
  saveFavorites(next);
  return next;
}

// ---- Repostajes ----
/** Rutas propias (tracks GPX/KML): [{ id, name, points, distanceKm, loop, addedAt }]. */
export const loadTracks = () => limpios(read(KEYS.tracks, []), (t) => Array.isArray(t.points));
export const saveTracks = (t) => write(KEYS.tracks, t);

export const loadLog = () => limpios(read(KEYS.log, []), (e) => typeof e.date === 'string');
export const saveLog = (l) => write(KEYS.log, l);
/**
 * Apunta algo borrado (un repostaje, una favorita, una ruta) con la hora, para que la sincronización no lo traiga de
 * vuelta desde otro dispositivo. Como mucho los 500 últimos de cada lista.
 */
export function recordarBorrado(id, clave = KEYS.logBorrados) {
  if (id == null) return;
  const v = read(clave, []);
  const otros = (Array.isArray(v) ? v : []).filter((b) => (typeof b === 'object' && b ? b.id : b) !== id);
  write(clave, [...otros, { id, at: Date.now() }].slice(-500));
}

export function newId() {
  return (crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(16).slice(2)}`);
}
