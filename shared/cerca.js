// Gasolineras cerca de un punto, y la copia de precios partida en «teselas».
//
// Lo usa el servidor (/api/stations) y también el móvil: si Render está dormido,
// la app lee las teselas de la rama `datos` de GitHub (siempre despierta) y hace
// aquí mismo la búsqueda que haría el servidor. Cada tesela es un cuadrado de
// medio grado (unos 55 × 40 km) con sus gasolineras y los precios de ayer.

import { haversineKm, bboxAround, inBbox } from './geo.js';
import { precioDe } from './fuels.js';

export const TESELA_GRADOS = 0.5;
export const TESELAS_URL = 'https://raw.githubusercontent.com/srchipiron/gasolineras-mapfre/datos/teselas/';

const round = (n, d) => Math.round(n * 10 ** d) / 10 ** d;

function passes(st, { fuel, publicOnly }) {
  if (fuel && precioDe(st.prices, fuel) == null) return false;
  if (publicOnly && st.saleType === 'R') return false;
  return true;
}

/**
 * Estaciones a menos de `radiusKm` de (lat, lon), ordenadas por distancia. Si hay más de `limit`, van las `limit`
 * más cercanas y además las más baratas del resto (una cuarta parte más): en una ciudad grande, la más barata del
 * radio puede estar más lejos que las 400 primeras.
 */
export function nearby(stations, { lat, lon, radiusKm = 10, fuel, publicOnly = false, limit = 400 }) {
  const box = bboxAround(lat, lon, radiusKm);
  const out = [];
  for (const st of stations) {
    if (!inBbox(st.lat, st.lon, box) || !passes(st, { fuel, publicOnly })) continue;
    const d = haversineKm(lat, lon, st.lat, st.lon);
    if (d <= radiusKm) out.push({ ...st, distanceKm: round(d, 3) });
  }
  out.sort((a, b) => a.distanceKm - b.distanceKm);
  if (!fuel || out.length <= limit) return out.slice(0, limit);
  const baratas = out.slice(limit)
    .sort((a, b) => precioDe(a.prices, fuel) - precioDe(b.prices, fuel) || a.distanceKm - b.distanceKm)
    .slice(0, Math.floor(limit / 4));
  return [...out.slice(0, limit), ...baratas.sort((a, b) => a.distanceKm - b.distanceKm)];
}

/** Nombre de la tesela de un punto, p. ej. «80_-8» para Madrid. */
export function claveTesela(lat, lon) {
  return `${Math.floor(lat / TESELA_GRADOS)}_${Math.floor(lon / TESELA_GRADOS)}`;
}

/** Teselas que tocan el círculo de `radiusKm` alrededor de (lat, lon). */
export function teselasCerca(lat, lon, radiusKm) {
  const b = bboxAround(lat, lon, radiusKm);
  const out = [];
  for (let i = Math.floor(b.minLat / TESELA_GRADOS); i <= Math.floor(b.maxLat / TESELA_GRADOS); i++) {
    for (let j = Math.floor(b.minLon / TESELA_GRADOS); j <= Math.floor(b.maxLon / TESELA_GRADOS); j++) out.push(`${i}_${j}`);
  }
  return out;
}

/**
 * Parte la copia de precios en teselas. `ayer` ({ date, prices }) añade a cada
 * estación sus precios de ayer, como hace el servidor. Devuelve { clave: tesela }.
 */
export function hacerTeselas(copia, ayer = null) {
  const prev = ayer?.prices ?? null;
  const cabecera = { fecha: copia.fecha, updatedAt: copia.updatedAt, fetchedAt: copia.fetchedAt, prevDate: prev ? ayer.date : null };
  const out = {};
  for (const st of copia.stations) {
    const k = claveTesela(st.lat, st.lon);
    out[k] ??= { ...cabecera, stations: [] };
    const p = prev?.[st.id];
    out[k].stations.push(p ? { ...st, prev: p } : st);
  }
  return out;
}

/**
 * Junta las teselas descargadas (las que no existen llegan como null: mar o
 * frontera) y responde igual que /api/stations, con `via: 'github'`.
 */
export function respuestaCerca(teselas, { lat, lon, radius, fuel, publicOnly = false }) {
  const llenas = teselas.filter(Boolean);
  if (!llenas.length) return null;
  // La más reciente manda (por si una tesela llegó de una caché más vieja).
  const cab = llenas.reduce((a, t) => (String(t.fetchedAt) > String(a.fetchedAt) ? t : a));
  const stations = nearby(llenas.flatMap((t) => t.stations ?? []), { lat, lon, radiusKm: radius, fuel, publicOnly });
  return {
    fecha: cab.fecha, updatedAt: cab.updatedAt, prevDate: cab.prevDate ?? null,
    center: { lat, lon }, radiusKm: radius, stations, via: 'github',
  };
}

// ---- Carga rápida en el móvil: si Render está dormido, la copia de GitHub. ----

/** Lo que se espera al servidor antes de probar con la copia de GitHub. */
export const PLAZO_SERVIDOR_MS = 2500;

/** Gasolineras cerca de un punto leídas de GitHub. null si la copia no tiene nada. */
export async function estacionesDeGitHub({ lat, lon, radius, fuel, publicOnly }, { fetchFn = globalThis.fetch, base = TESELAS_URL, timeoutMs = 15000 } = {}) {
  const teselas = await Promise.all(teselasCerca(lat, lon, radius).map(async (k) => {
    const res = await fetchFn(`${base}${k}.json`, { signal: AbortSignal.timeout(timeoutMs) });
    if (res.status === 404) return null; // mar o frontera: no hay gasolineras
    if (!res.ok) throw new Error(`La copia de GitHub respondió ${res.status}`);
    return res.json();
  }));
  return respuestaCerca(teselas, { lat, lon, radius, fuel, publicOnly });
}

const esperandoServidor = (err) => !err?.status || [502, 503, 504].includes(err.status);

/**
 * Pide la zona al servidor y, si en `plazoMs` no ha contestado (o contesta que
 * está despertando), a GitHub. Devuelve { data, servidor }: `servidor` es la
 * petición al servidor aún en marcha cuando los datos vienen de GitHub, para
 * cambiarlos por los suyos cuando llegue.
 */
export async function pedirCerca(params, { pedirServidor, pedirGitHub = estacionesDeGitHub, plazoMs = PLAZO_SERVIDOR_MS, usarGitHub = true } = {}) {
  const servidor = pedirServidor(params);
  if (!usarGitHub) return { data: await servidor };
  let reloj;
  const primero = await Promise.race([
    servidor.then((d) => ({ d }), (e) => ({ e })),
    new Promise((r) => { reloj = setTimeout(() => r({ lento: true }), plazoMs); }),
  ]);
  clearTimeout(reloj);
  if (primero.d) return { data: primero.d };
  if (primero.e && !esperandoServidor(primero.e)) throw primero.e;
  try {
    const data = await pedirGitHub(params);
    if (data?.stations?.length) {
      servidor.catch(() => {}); // si al final falla, ya da igual
      return { data, servidor: primero.lento ? servidor : null };
    }
  } catch { /* sin copia: se sigue esperando al servidor */ }
  if (primero.e) throw primero.e;
  return { data: await servidor };
}

// ---- Histórico de cada gasolinera (gráfica de la ficha) ----

export const HISTORIAL_URL = 'https://raw.githubusercontent.com/srchipiron/gasolineras-mapfre/datos/historial/';

/** Parte historico.json ({ dias, prices }) en teselas, con la posición de cada gasolinera de la copia. */
export function historialPorTesela(historico, copia) {
  const out = {};
  if (!historico?.dias?.length) return out;
  for (const st of copia?.stations ?? []) {
    const p = historico.prices?.[st.id];
    if (!p) continue;
    const k = claveTesela(st.lat, st.lon);
    out[k] ??= { dias: historico.dias, prices: {} };
    out[k].prices[st.id] = p;
  }
  return out;
}

/** Serie de una gasolinera como la da /api/history: [{ date, prices: { carburante: precio } }]. */
export function serieDeHistorial(tesela, id) {
  const p = tesela?.prices?.[id];
  if (!p) return [];
  return tesela.dias.map((date, i) => {
    const prices = {};
    for (const [fuel, serie] of Object.entries(p)) if (serie[i] != null) prices[fuel] = serie[i];
    return { date, prices };
  }).filter((x) => Object.keys(x.prices).length);
}

/** Histórico de una gasolinera desde GitHub ([] si no hay). */
export async function historialDeGitHub(st, { fetchFn = globalThis.fetch, base = HISTORIAL_URL, timeoutMs = 15000 } = {}) {
  const res = await fetchFn(`${base}${claveTesela(st.lat, st.lon)}.json`, { signal: AbortSignal.timeout(timeoutMs) });
  if (res.status === 404) return [];
  if (!res.ok) throw new Error(`La copia de GitHub respondió ${res.status}`);
  return serieDeHistorial(await res.json(), st.id);
}

/** Junta dos series por fecha; la primera manda si coinciden. */
export function juntarSeries(a = [], b = []) {
  const m = new Map();
  for (const p of b) m.set(p.date, p);
  for (const p of a) m.set(p.date, p);
  return [...m.values()].sort((x, y) => (x.date < y.date ? -1 : 1));
}

/**
 * Cambio de precio en la última semana a partir de los puntos de la gráfica
 * ([{ date, value }], de más viejo a más nuevo): { delta, dias } o null.
 */
export function cambioSemana(pts) {
  const v = (pts ?? []).filter((p) => p.value != null);
  if (v.length < 2) return null;
  const ultimo = v.at(-1);
  const t = (d) => Date.parse(`${d}T12:00:00Z`);
  const hace7 = t(ultimo.date) - 7 * 86400000;
  const base = v.find((p) => t(p.date) >= hace7) ?? v[0];
  if (base === ultimo) return null;
  return { delta: ultimo.value - base.value, dias: Math.round((t(ultimo.date) - t(base.date)) / 86400000) };
}
