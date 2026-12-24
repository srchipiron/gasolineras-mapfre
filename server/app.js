// Servidor HTTP sin dependencias: API JSON + ficheros estáticos de la PWA.

import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { join, normalize, extname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import { nearby, alongRoute } from './search.js';
import { matchEntries, provinceSummary, normalizeOfficial } from './adheridas.js';
import { checkAdminKey, createAttemptLimiter, writeJsonAtomic, commitToGitHub } from './publish.js';
import { DEFAULT_PROGRAM, emptyOfficial } from '../shared/treboles.js';
import { FUELS } from '../shared/fuels.js';
import { provinciaName } from '../shared/provincias.js';
import { APP_VERSION } from '../shared/changelog.js';
import { dayAverages, trendSummary } from './tendencia.js';
import { createCaptureStore } from './capturas.js';
import { parseLocatorPayload } from '../shared/locator.js';
import { isMapfreOrigin } from '../shared/capturar.js';
import { cumulativeKm } from '../shared/geo.js';
import { MAX_TRACK_POINTS } from '../shared/track.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const STATIC_DIRS = [
  { prefix: '/shared/', dir: join(ROOT, 'shared') },
  { prefix: '/', dir: join(ROOT, 'public') },
];

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
};

const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: https://tile.openstreetmap.org https://*.tile.openstreetmap.org",
  // búsqueda de direcciones desde el móvil, sincronizar entre dispositivos (shared/sincronizar.js) y la copia de
  // precios de GitHub cuando el servidor está dormido (shared/cerca.js)
  "connect-src 'self' https://nominatim.openstreetmap.org https://vbbgtdbsvrzvxubmvfwo.supabase.co https://raw.githubusercontent.com",
  "manifest-src 'self'",
  "worker-src 'self'",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  // Revisión de buenas prácticas (1.56.5): sin plugins ni formularios que manden datos fuera.
  "object-src 'none'",
  "form-action 'self'",
].join('; ');

// Lo que la app puede pedir al navegador: ubicación y pantalla encendida (plan de ruta y carnet). Nada más.
const PERMISOS = 'geolocation=(self), screen-wake-lock=(self), camera=(), microphone=(), payment=(), usb=(), serial=()';

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function num(v, name, { min = -Infinity, max = Infinity, def } = {}) {
  if (v == null || v === '') {
    if (def !== undefined) return def;
    throw new HttpError(400, `Falta el parámetro ${name}`);
  }
  const n = Number(v);
  if (!Number.isFinite(n) || n < min || n > max) throw new HttpError(400, `Parámetro ${name} no válido`);
  return n;
}

function latLon(v, name) {
  const parts = String(v ?? '').split(',');
  if (parts.length !== 2) throw new HttpError(400, `Parámetro ${name} no válido (usa lat,lon)`);
  return { lat: num(parts[0], `${name}.lat`, { min: -90, max: 90 }), lon: num(parts[1], `${name}.lon`, { min: -180, max: 180 }) };
}

function fuelParam(v) {
  if (!v) return undefined;
  if (!/^[A-Za-z0-9]{1,40}$/.test(v)) throw new HttpError(400, 'Carburante no válido');
  return v;
}

async function readJson(req, limitBytes) {
  if (!/application\/json/.test(req.headers['content-type'] ?? '')) throw new HttpError(415, 'Se esperaba JSON');
  const chunks = [];
  let size = 0;
  for await (const c of req) {
    size += c.length;
    if (size > limitBytes) throw new HttpError(413, 'Demasiados datos');
    chunks.push(c);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new HttpError(400, 'JSON no válido');
  }
}

async function readText(req, limitBytes) {
  const chunks = [];
  let size = 0;
  for await (const c of req) {
    size += c.length;
    if (size > limitBytes) throw new HttpError(413, 'Demasiados datos');
    chunks.push(c);
  }
  return Buffer.concat(chunks).toString('utf8');
}

// Respuestas que no cambian entre peticiones (la lista de adheridas, los
// ficheros de la app): se serializan y comprimen una sola vez y llevan ETag,
// así el móvil que ya las tiene recibe un 304 vacío en vez de volver a bajarlas.
const packed = new WeakMap(); // objeto devuelto por la API -> { buf, gz, etag }
function pack(buf) {
  return { buf, gz: null, etag: `"${createHash('sha1').update(buf).digest('base64url').slice(0, 20)}"` };
}
const gzOf = (p) => (p.gz ??= gzipSync(p.buf));

function send(req, res, status, body, headers = {}, cached = null) {
  let p = cached;
  if (!p && status === 200 && body && typeof body === 'object' && !Buffer.isBuffer(body)) {
    p = packed.get(body);
    if (!p) packed.set(body, (p = pack(Buffer.from(JSON.stringify(body)))));
  }
  let buf = p ? p.buf : Buffer.isBuffer(body) ? body : Buffer.from(typeof body === 'string' ? body : JSON.stringify(body));
  const h = {
    'X-Content-Type-Options': 'nosniff',
    // Los servidores de mapas de OpenStreetMap exigen saber desde qué web se
    // piden las teselas: sin el origen devuelven «Access blocked».
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    ...headers,
  };
  if (!h['Content-Type']) h['Content-Type'] = MIME['.json'];
  const compressible = /json|text|javascript|svg|manifest/.test(h['Content-Type']);
  if (p) {
    h.ETag = p.etag;
    if (req.headers['if-none-match'] === p.etag) {
      delete h['Content-Type'];
      res.writeHead(304, h);
      return res.end();
    }
  }
  if (compressible && buf.length > 1024 && /\bgzip\b/.test(req.headers['accept-encoding'] ?? '')) {
    buf = p ? gzOf(p) : gzipSync(buf);
    h['Content-Encoding'] = 'gzip';
    h['Vary'] = 'Accept-Encoding';
  }
  h['Content-Length'] = buf.length;
  res.writeHead(status, h);
  res.end(req.method === 'HEAD' ? undefined : buf);
}

/**
 * @param {object} deps
 * @param {import('./store.js').StationStore} deps.store
 * @param {{search(q:string):Promise<object[]>}} deps.geocoder
 * @param {{route(a:object,b:object):Promise<object>}} deps.router
 * @param {{forStation(st:object, days:number):Promise<object>}} deps.history
 */
export function createApp({
  store, geocoder, router, history, trend = null, official = { get: async () => emptyOfficial() }, demo = false, logger = console,
  publish = null, // { adminKey, officialFile, github: { token, repo, branch } | null }
  captures = createCaptureStore(),
}) {
  const perIp = createAttemptLimiter({ max: 5 });
  const global = createAttemptLimiter({ max: 30 });
  // Render añade la IP real al final de X-Forwarded-For.
  const clientIp = (req) => String(req.headers['x-forwarded-for'] ?? '').split(',').map((s) => s.trim()).filter(Boolean).pop() || req.socket.remoteAddress || '?';

  async function publishOfficial(req) {
    if (!publish?.adminKey || !publish.officialFile) {
      throw new HttpError(503, 'Publicar no está activado en el servidor: falta la variable ADMIN_KEY');
    }
    const ip = clientIp(req);
    if (perIp.blocked(ip) || global.blocked('*')) throw new HttpError(429, 'Demasiados intentos con la clave incorrecta: espera 15 minutos');
    const body = await readJson(req, 4 * 1024 * 1024);
    if (!checkAdminKey(body?.key, publish.adminKey)) {
      perIp.fail(ip);
      global.fail('*');
      throw new HttpError(403, 'Clave de administrador incorrecta');
    }
    perIp.reset(ip);
    const list = normalizeOfficial(body?.list);
    const n = Object.keys(list.stations).length;
    if (!n) throw new HttpError(400, 'La lista está vacía');
    list.version = 1;
    list.updatedAt = new Date().toISOString().slice(0, 10);
    list.source = 'Mapa oficial de Club MAPFRE (publicada desde la app)';
    await writeJsonAtomic(publish.officialFile, list);
    logger.info?.(`Lista de adheridas publicada desde la app: ${n} gasolineras`);
    let github = null;
    let warning = null;
    if (publish.github?.token) {
      try {
        github = await commitToGitHub({
          ...publish.github,
          path: 'config/adheridas.json',
          content: `${JSON.stringify(list, null, 2)}\n`,
          message: `Lista de adheridas publicada desde la app (${n} gasolineras)`,
        });
      } catch (err) {
        logger.warn?.(`No se pudo subir la lista a GitHub: ${err.message}`);
        warning = `Guardada en el servidor, pero no se pudo subir a GitHub (${err.message}): se perderá cuando el servidor se reinicie.`;
      }
    } else {
      warning = 'Guardada en el servidor, pero sin GITHUB_TOKEN se perderá cuando Render se reinicie o se despliegue una versión nueva.';
    }
    return { saved: true, stations: n, updatedAt: list.updatedAt, github, warning };
  }

  // Medias de hoy (precios actuales), recalculadas solo cuando cambian los datos.
  let todayAvg = { key: null, data: null };
  const todayAverages = () => {
    if (todayAvg.key !== store.fetchedAt) todayAvg = { key: store.fetchedAt, data: dayAverages(store.stations) };
    return todayAvg.data;
  };

  function requireData() {
    if (!store.ready) {
      throw new HttpError(503, store.lastError ? `Sin datos de precios: ${store.lastError.message}` : 'Cargando precios, inténtalo en unos segundos');
    }
  }

  // Añade los precios de ayer a cada estación, si se conocen.
  const withPrev = (st) => {
    const prev = store.prevFor?.(st.id);
    return prev ? { ...st, prev } : st;
  };

  const routes = {
    // version: la del código que corre en el servidor (la publicada).
    'GET /api/status': () => ({ ...store.status(), version: APP_VERSION, demo, trendDays: trend ? trend.days.size : 0, canPublish: !!publish?.adminKey, publishPersists: !!publish?.github?.token }),

    'GET /api/program': () => DEFAULT_PROGRAM,

    'GET /api/trend': (q) => {
      requireData();
      const province = q.get('province') ?? '';
      if (!/^(\d{2}|ES)$/.test(province)) throw new HttpError(400, 'Provincia no válida');
      const fuel = fuelParam(q.get('fuel')) ?? 'gasoleoA';
      const series = trend ? trend.series({ province, fuel, today: todayAverages() }) : [];
      return {
        province,
        provinceName: province === 'ES' ? 'España' : provinciaName(province),
        fuel,
        series,
        summary: trendSummary(series, 'avg'),
        national: trendSummary(series, 'es'),
        days: series.filter((p) => p.avg != null).length,
      };
    },

    'GET /api/fuels': () => {
      const counts = store.fuelCounts();
      return FUELS.filter((f) => counts[f.key]).map((f) => ({ ...f, count: counts[f.key] }));
    },

    'GET /api/stations': (q) => {
      requireData();
      const lat = num(q.get('lat'), 'lat', { min: -90, max: 90 });
      const lon = num(q.get('lon'), 'lon', { min: -180, max: 180 });
      const radiusKm = num(q.get('radius'), 'radius', { min: 0.1, max: 100, def: 10 });
      const limit = num(q.get('limit'), 'limit', { min: 1, max: 2000, def: 400 });
      const stations = nearby(store.stations, {
        lat, lon, radiusKm, limit,
        fuel: fuelParam(q.get('fuel')),
        publicOnly: q.get('public') === '1',
      });
      return { fecha: store.fecha, updatedAt: store.updatedAt, prevDate: store.prev?.date ?? null, center: { lat, lon }, radiusKm, stations: stations.map(withPrev) };
    },

    'GET /api/stations/byIds': (q) => {
      requireData();
      const ids = String(q.get('ids') ?? '').split(',').filter(Boolean).slice(0, 200);
      return { fecha: store.fecha, stations: ids.map((id) => store.byId.get(id)).filter(Boolean).map(withPrev) };
    },

    'GET /api/route': async (q) => {
      requireData();
      const from = latLon(q.get('from'), 'from');
      const to = latLon(q.get('to'), 'to');
      const corridorKm = num(q.get('corridor'), 'corridor', { min: 0.2, max: 20, def: 2 });
      let route;
      try {
        route = await router.route(from, to);
      } catch (err) {
        throw new HttpError(502, `No se pudo calcular la ruta: ${err.message}`);
      }
      const stations = alongRoute(store.stations, route.polyline, {
        corridorKm,
        fuel: fuelParam(q.get('fuel')),
        publicOnly: q.get('public') === '1',
      });
      return { fecha: store.fecha, route, corridorKm, stations: stations.map(withPrev) };
    },

    'GET /api/geocode': async (q) => {
      const text = String(q.get('q') ?? '').trim();
      if (text.length < 2 || text.length > 200) throw new HttpError(400, 'Escribe al menos 2 caracteres');
      try {
        return { results: await geocoder.search(text) };
      } catch (err) {
        throw new HttpError(502, `No se pudo buscar la dirección: ${err.message}`);
      }
    },
  };

  routes['GET /api/adheridas'] = () => official.get();

  // Gasolineras a lo largo de un track propio (GPX/KML leído en el móvil, ver
  // shared/track.js): como /api/route, pero la ruta la pone el usuario.
  async function stationsOnTrack(req) {
    requireData();
    const body = await readJson(req, 512 * 1024);
    const raw = Array.isArray(body?.points) ? body.points : null;
    if (!raw || raw.length < 2 || raw.length > MAX_TRACK_POINTS) throw new HttpError(400, `El track debe tener entre 2 y ${MAX_TRACK_POINTS} puntos`);
    const polyline = [];
    for (const p of raw) {
      const lat = Number(p?.[0]), lon = Number(p?.[1]);
      if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) throw new HttpError(400, 'Punto del track no válido');
      polyline.push([lat, lon]);
    }
    const corridorKm = Math.min(20, Math.max(0.2, Number(body.corridor) || 2));
    const cum = cumulativeKm(polyline);
    const distanceKm = Math.round(cum[cum.length - 1] * 10) / 10;
    const stations = alongRoute(store.stations, polyline, {
      corridorKm,
      fuel: fuelParam(typeof body.fuel === 'string' ? body.fuel : null),
      publicOnly: body.public === 1 || body.public === true,
      limit: 1500,
    });
    return { fecha: store.fecha, route: { polyline, distanceKm, durationMin: null }, corridorKm, stations: stations.map(withPrev) };
  }

  // Empareja estaciones del localizador oficial (ya extraídas en el navegador)
  // con las del Ministerio. No guarda nada: solo devuelve el resultado.
  async function matchOfficial(req) {
    requireData();
    const body = await readJson(req, 4 * 1024 * 1024);
    const entries = Array.isArray(body?.entries) ? body.entries : null;
    if (!entries || entries.length > 20000) throw new HttpError(400, 'Faltan las estaciones (entries)');
    const clean = [];
    for (const e of entries) {
      const lat = Number(e?.lat), lon = Number(e?.lon);
      if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
      clean.push({
        lat, lon,
        nombre: typeof e.nombre === 'string' ? e.nombre.slice(0, 120) : '',
        tipo: ['repsol', 'colaboradora'].includes(e.tipo) ? e.tipo : 'colaboradora',
        direccion: typeof e.direccion === 'string' ? e.direccion.slice(0, 200) : '',
        localidad: typeof e.localidad === 'string' ? e.localidad.slice(0, 100) : '',
        ventajas: typeof e.ventajas === 'string' ? e.ventajas.slice(0, 300) : '',
      });
    }
    const { matched, unmatched } = matchEntries(clean, store.stations);
    const totals = {};
    for (const s of store.stations) totals[s.idProvincia] = (totals[s.idProvincia] ?? 0) + 1;
    const provinces = provinceSummary(matched).map((p) => ({ ...p, total: totals[p.idProvincia] ?? 0 }));
    return { received: clean.length, matched, unmatched, provinces };
  }

  // Marcador «Enviar a Tréboles» (shared/capturar.js): el mapa oficial, en el
  // navegador del usuario, sube la lista que acaba de recibir. Es la única
  // petición que se acepta desde otra web, y solo desde el mapa oficial.
  async function receiveCapture(req, res, origin) {
    const cors = { 'Access-Control-Allow-Origin': origin, Vary: 'Origin' };
    if (req.method === 'OPTIONS') {
      res.writeHead(204, { ...cors, 'Access-Control-Allow-Methods': 'POST', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Allow-Private-Network': 'true', 'Access-Control-Max-Age': '600' });
      return res.end();
    }
    let payload;
    try {
      payload = JSON.parse(await readText(req, 12 * 1024 * 1024));
    } catch (err) {
      throw err.status ? err : new HttpError(400, 'JSON no válido');
    }
    const entries = parseLocatorPayload(payload).slice(0, 20000);
    if (!entries.length) throw new HttpError(400, 'No hay gasolineras del mapa oficial en los datos');
    const id = captures.put(entries);
    send(req, res, 200, { id, count: entries.length }, { ...cors, 'Cache-Control': 'no-store' });
  }

  async function handleApi(req, url) {
    const key = `${req.method === 'HEAD' ? 'GET' : req.method} ${url.pathname}`;
    if (routes[key]) return routes[key](url.searchParams);
    if (key === 'POST /api/track') return stationsOnTrack(req);
    if (key === 'POST /api/adheridas/match') return matchOfficial(req);
    if (key === 'POST /api/adheridas/publish') return publishOfficial(req);
    if (key === 'POST /api/refresh') {
      // Botón «Actualizar»: precios recién descargados del Ministerio (como
      // mucho una descarga cada 5 min; si no, los que ya hay).
      const refreshed = demo ? false : await store.refreshIfOlder?.();
      return { refreshed: !!refreshed, ...store.status() };
    }

    let m = /^\/api\/adheridas\/captura\/([\w-]{8,40})$/.exec(url.pathname);
    if (m && req.method === 'GET') {
      const entries = captures.take(m[1]);
      if (!entries) throw new HttpError(404, 'Esta lista ya se recogió o ha caducado: vuelve a pulsar «Enviar a Tréboles» en el mapa oficial');
      return { entries };
    }
    m = /^\/api\/stations\/([A-Za-z0-9_-]{1,40})$/.exec(url.pathname); // «_» y «-»: ids de la reserva Excel
    if (m && (req.method === 'GET' || req.method === 'HEAD')) {
      requireData();
      const st = store.byId.get(m[1]);
      if (!st) throw new HttpError(404, 'Estación no encontrada');
      return { fecha: store.fecha, station: withPrev(st) };
    }
    m = /^\/api\/history\/([A-Za-z0-9_-]{1,40})$/.exec(url.pathname);
    if (m && (req.method === 'GET' || req.method === 'HEAD')) {
      requireData();
      const st = store.byId.get(m[1]);
      if (!st) throw new HttpError(404, 'Estación no encontrada');
      const days = num(url.searchParams.get('days'), 'days', { min: 1, max: 90, def: 30 });
      return { stationId: st.id, ...(await history.forStation(st, days)) };
    }
    throw new HttpError(404, 'Ruta de API desconocida');
  }

  const staticCache = new Map(); // fichero -> { mtimeMs, size, buf, gz, etag }
  async function serveStatic(req, res, url) {
    let pathname;
    try {
      pathname = decodeURIComponent(url.pathname);
    } catch {
      throw new HttpError(400, 'Ruta no válida');
    }
    if (pathname.includes('\0')) throw new HttpError(400, 'Ruta no válida');
    for (const { prefix, dir } of STATIC_DIRS) {
      if (!pathname.startsWith(prefix)) continue;
      let rel = pathname.slice(prefix.length);
      if (rel === '' || rel.endsWith('/')) rel += 'index.html';
      const file = normalize(join(dir, rel));
      if (!file.startsWith(dir + sep)) throw new HttpError(403, 'Prohibido');
      try {
        const s = await stat(file);
        if (!s.isFile()) continue;
        let c = staticCache.get(file);
        if (!c || c.mtimeMs !== s.mtimeMs || c.size !== s.size) {
          c = { mtimeMs: s.mtimeMs, size: s.size, ...pack(await readFile(file)) };
          staticCache.set(file, c);
        }
        const body = c.buf;
        const ext = extname(file);
        const headers = {
          'Content-Type': MIME[ext] ?? 'application/octet-stream',
          'Cache-Control': ext === '.html' || file.endsWith('sw.js') ? 'no-cache' : 'public, max-age=3600',
        };
        if (ext === '.html') {
          headers['Content-Security-Policy'] = CSP;
          headers['X-Frame-Options'] = 'DENY';
          headers['Permissions-Policy'] = PERMISOS;
          // Otra web abierta desde la app (Google Maps…) no puede tocar esta ventana.
          headers['Cross-Origin-Opener-Policy'] = 'same-origin';
          // Solo detrás de HTTPS (Render): que el navegador no vuelva a entrar nunca por http.
          // Sin includeSubDomains: onrender.com es de todos.
          if (req.headers['x-forwarded-proto'] === 'https') headers['Strict-Transport-Security'] = 'max-age=31536000';
        }
        return send(req, res, 200, body, headers, c);
      } catch (err) {
        if (err.code !== 'ENOENT' && err.code !== 'ENOTDIR') throw err;
      }
    }
    throw new HttpError(404, 'No encontrado');
  }

  return async function handler(req, res) {
    const t0 = Date.now();
    // Una ruta rara («//», «//[») no puede tumbar el servidor: se contesta 400 (auditoría 22/12).
    let url;
    try {
      url = new URL(req.url, 'http://localhost');
    } catch {
      if (!res.headersSent) send(req, res, 400, '400 Dirección no válida', { 'Content-Type': MIME['.txt'] });
      return;
    }
    try {
      if (url.pathname === '/api/adheridas/captura' && (req.method === 'POST' || req.method === 'OPTIONS')) {
        const origin = req.headers.origin;
        if (!isMapfreOrigin(origin)) throw new HttpError(403, 'Solo desde el mapa oficial de Club MAPFRE');
        await receiveCapture(req, res, origin);
      } else if (url.pathname.startsWith('/api/')) {
        if (req.method === 'POST' && req.headers['sec-fetch-site'] && req.headers['sec-fetch-site'] !== 'same-origin') {
          throw new HttpError(403, 'Petición de otro origen');
        }
        const data = await handleApi(req, url);
        send(req, res, 200, data, { 'Cache-Control': 'no-cache' });
      } else if (url.pathname === '/data/adheridas.json' && (req.method === 'GET' || req.method === 'HEAD')) {
        // La lista de adheridas como fichero de la app: el service worker la
        // precarga y el móvil la tiene sin conexión desde que instala la app.
        send(req, res, 200, await official.get(), { 'Cache-Control': 'no-cache' });
      } else if (req.method === 'GET' || req.method === 'HEAD') {
        await serveStatic(req, res, url);
      } else {
        throw new HttpError(405, 'Método no permitido');
      }
    } catch (err) {
      const status = err.status ?? 500;
      if (status >= 500) logger.error?.(`${req.method} ${url.pathname} -> ${status}: ${err.message}`);
      const body = url.pathname.startsWith('/api/') ? { error: err.message } : `${status} ${err.message}`;
      if (!res.headersSent) {
        const headers = url.pathname.startsWith('/api/') ? {} : { 'Content-Type': MIME['.txt'] };
        // Si no se ha leído el cuerpo (demasiado grande, o no era JSON), la conexión queda a medias: se cierra para
        // que el siguiente pedido por ella no se quede colgado.
        if (status === 413 || status === 415) headers.Connection = 'close';
        // Que el marcador del mapa oficial pueda leer el motivo del error.
        if (url.pathname === '/api/adheridas/captura' && isMapfreOrigin(req.headers.origin)) {
          Object.assign(headers, { 'Access-Control-Allow-Origin': req.headers.origin, Vary: 'Origin' });
        }
        send(req, res, status, body, headers);
      } else {
        res.end();
      }
    } finally {
      if (process.env.LOG_REQUESTS === '1') logger.info?.(`${req.method} ${url.pathname} ${res.statusCode} ${Date.now() - t0}ms`);
    }
  };
}

export function createHttpServer(deps) {
  return createServer(createApp(deps));
}
