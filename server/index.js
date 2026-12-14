#!/usr/bin/env node
// Punto de entrada: `npm start` (datos reales) o `npm run demo` (datos inventados).

import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { networkInterfaces } from 'node:os';
import { createHttpServer } from './app.js';
import { StationStore } from './store.js';
import { createMineturClient, DEFAULT_BASE_URL } from './minetur.js';
import { createGeocoder, createRouter, createHistory } from './services.js';
import { generateDemoResponse, generateDemoPrevResponse, generateDemoDayResponse, createDemoGeocoder, createDemoRouter, createDemoHistory } from './demo.js';
import { createOfficialSource, createReviewedSource, createRemoteOfficialSource, createNewestOfficialSource } from './adheridas.js';
import { TrendStore } from './tendencia.js';
import { createCopiaLoader, byPriority, firstSuccess, DEFAULT_COPIA_URL } from './copia.js';
import { createHistorialLoader } from './historial.js';
import { createExcelLoader, DEFAULT_EXCEL_URL } from './excel.js';
import { createGpsLoader, DEFAULT_GPS_URL } from './gps.js';
import { createGeoportalLoader, DEFAULT_GEOPORTAL_URL } from './geoportal.js';

const env = process.env;
const ROOT = fileURLToPath(new URL('..', import.meta.url));
const DATA_DIR = env.DATA_DIR ?? join(ROOT, 'data');
const demo = env.DEMO === '1' || process.argv.includes('--demo');
const OFFICIAL_FILE = env.ADHERIDAS_FILE ?? join(ROOT, 'config', 'adheridas.json');
const port = Number(env.PORT ?? 3000);
const host = env.HOST ?? '0.0.0.0';
const logger = {
  info: (m) => console.log(`[${new Date().toISOString()}] ${m}`),
  warn: (m) => console.warn(`[${new Date().toISOString()}] AVISO ${m}`),
  error: (m) => console.error(`[${new Date().toISOString()}] ERROR ${m}`),
};

const copiaLoader = env.COPIA_URL === 'off' ? null : createCopiaLoader({ url: env.COPIA_URL ?? DEFAULT_COPIA_URL });
// Fuentes oficiales en directo cuando el Ministerio cae, por este orden: la búsqueda del Geoportal y, si falla, su
// Excel (todo en un fichero). El Excel no trae IDEESS: se recupera por coordenadas con lo que ya tengamos.
const geoportalLoader = env.GEOPORTAL_URL === 'off' ? null : createGeoportalLoader({ url: env.GEOPORTAL_URL ?? DEFAULT_GEOPORTAL_URL, logger });
const excelLoader = env.EXCEL_URL === 'off' ? null : createExcelLoader({
  url: env.EXCEL_URL ?? DEFAULT_EXCEL_URL,
  logger,
  referencia: async () => (store.ready ? store.stations : (await copiaLoader?.().catch(() => null))?.stations ?? []),
});
// Último recurso: los ficheros diarios para GPS del Ministerio (otro servidor), aplicados a la última copia buena.
const gpsLoader = env.GPS_URL === 'off' ? null : createGpsLoader({
  url: env.GPS_URL ?? DEFAULT_GPS_URL,
  logger,
  referencia: async () => (store.ready ? store.stations : (await copiaLoader?.().catch(() => null))?.stations ?? []),
});
// En directo, por orden: búsqueda del Geoportal, su Excel y, por último, los ficheros diarios (que solo valen si son más
// nuevos que lo que ya se tiene: el almacén lo comprueba).
const liveLoader = geoportalLoader || excelLoader || gpsLoader ? firstSuccess([geoportalLoader, excelLoader, gpsLoader]) : null;

function backupLoader() {
  return copiaLoader || liveLoader ? byPriority({ copia: copiaLoader, geoportal: liveLoader }) : null;
}

const client = createMineturClient({ baseUrl: env.MINETUR_BASE_URL ?? DEFAULT_BASE_URL });
// Histórico propio guardado con la copia (precios de ayer y medias diarias), para cuando el Ministerio no da los suyos.
const historial = env.COPIA_URL === 'off' ? null : createHistorialLoader({ copiaUrl: env.COPIA_URL ?? DEFAULT_COPIA_URL });

/** Precios de ayer: los del Ministerio y, si no responde, los del histórico propio. */
async function loadPrevDay(date, fecha) {
  try {
    return await client.fetchHistAll(date);
  } catch (err) {
    if (!historial) throw err;
    try {
      return await historial.ayer(fecha);
    } catch (err2) {
      throw new Error(`${err.message} · histórico de la copia: ${err2.message}`);
    }
  }
}

// Precio medio por provincia de los últimos 14 días (tendencia).
const trend = new TrendStore({
  loadDay: demo ? async (date) => generateDemoDayResponse(date) : (date) => client.fetchHistAll(date),
  loadRemote: demo || !historial ? null : () => historial.tendencia(),
  cacheFile: demo ? null : join(DATA_DIR, 'tendencia.json'),
  delayMs: demo ? 0 : 20_000,
  logger,
});

const store = new StationStore({
  onPrev: demo ? null : (date, stations) => trend.addDay(date, stations),
  load: demo ? async () => generateDemoResponse() : () => client.fetchAll(),
  // Si el Ministerio cae, por este orden: la copia de la última descarga buena del Ministerio en GitHub (si es de hace
  // menos de 3 h), el Geoportal de Gasolineras (la web oficial del Ministerio) y, al final, una copia vieja.
  // COPIA_URL=off o GEOPORTAL_URL=off las desactivan.
  loadBackup: demo ? null : backupLoader(),
  // Con una copia de GitHub de más de 45 min, se prueba el Geoportal en segundo plano para tener precios en directo.
  loadLive: demo ? null : liveLoader,
  loadPrev: demo ? async () => generateDemoPrevResponse() : loadPrevDay,
  cacheFile: demo ? null : join(DATA_DIR, 'estaciones.json'),
  prevCacheFile: demo ? null : (date) => join(DATA_DIR, `precios-${date}.json`),
  refreshMs: Number(env.REFRESH_MINUTES ?? 30) * 60 * 1000,
  source: demo ? 'demo' : 'minetur',
  logger,
});

const deps = {
  store,
  trend,
  demo,
  logger,
  geocoder: demo ? createDemoGeocoder() : createGeocoder({ baseUrl: env.NOMINATIM_URL }),
  router: demo ? createDemoRouter() : createRouter({ baseUrl: env.OSRM_URL }),
  history: demo ? createDemoHistory() : createHistory({ client, cacheDir: join(DATA_DIR, 'historico'), logger }),
  // Lista compartida de gasolineras adheridas (se versiona en el repositorio),
  // revisada sola con cada descarga del Ministerio (cambios de rótulo a otra cadena).
  // Si hay una más nueva en la rama `adheridas` (la descarga diaria del localizador), se usa esa.
  official: createReviewedSource(
    demo || env.ADHERIDAS_URL === 'off'
      ? createOfficialSource(OFFICIAL_FILE)
      : createNewestOfficialSource([createOfficialSource(OFFICIAL_FILE), createRemoteOfficialSource({ url: env.ADHERIDAS_URL || undefined, logger })]),
    store,
  ),
  // Publicar la lista para todos desde la app (Ajustes). Sin ADMIN_KEY no se puede.
  publish: env.ADMIN_KEY
    ? {
      adminKey: env.ADMIN_KEY,
      officialFile: OFFICIAL_FILE,
      github: env.GITHUB_TOKEN ? { token: env.GITHUB_TOKEN, repo: env.GITHUB_REPO ?? 'srchipiron/gasolineras-mapfre', branch: env.GITHUB_BRANCH ?? 'main' } : null,
    }
    : null,
};

const server = createHttpServer(deps);
server.listen(port, host, () => {
  logger.info(`Gasolineras Club MAPFRE ${demo ? '(MODO DEMO, precios inventados) ' : ''}en http://localhost:${port}`);
  if (host === '0.0.0.0') {
    for (const addrs of Object.values(networkInterfaces())) {
      for (const a of addrs ?? []) {
        if (a.family === 'IPv4' && !a.internal) logger.info(`  En tu red local: http://${a.address}:${port}`);
      }
    }
  }
});

store.init().catch((err) => logger.error(err.message));
trend.init({ startDelayMs: demo ? 1000 : 90_000 }).catch((err) => logger.error(err.message));

for (const sig of ['SIGINT', 'SIGTERM']) {
  process.on(sig, () => {
    store.stop();
    trend.stop();
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 2000).unref();
  });
}
