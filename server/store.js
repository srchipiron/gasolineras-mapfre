// Almacén en memoria de las estaciones, con refresco periódico y copia en
// disco para arrancar sin conexión o si el Ministerio no responde.

import { readFile, writeFile, mkdir, rename } from 'node:fs/promises';
import { dirname } from 'node:path';
import { parseResponse } from './minetur.js';

/** Fecha de hoy en España peninsular (aaaa-mm-dd), sea cual sea la zona del servidor. */
export function madridDate(now = new Date(), offsetDays = 0) {
  const d = new Date(now.getTime() + offsetDays * 86400000);
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
}

export class StationStore {
  /**
   * @param {object} o
   * @param {() => Promise<object>} o.load devuelve la respuesta en bruto de la API
   * @param {string} [o.cacheFile] ruta del JSON cacheado en disco
   * @param {number} [o.refreshMs] cada cuánto refrescar (0 = nunca)
   * @param {string} [o.source] 'minetur' | 'demo'
   */
  constructor({ load, loadBackup = null, loadLive = null, liveAfterMs = 45 * 60 * 1000, loadPrev = null, onPrev = null, cacheFile, prevCacheFile = null, refreshMs = 30 * 60 * 1000, source = 'minetur', logger = console }) {
    this.load = load;
    this.loadBackup = loadBackup; // () => copia de los últimos precios buenos (ver copia.js), si el Ministerio falla
    this.usingBackup = false;
    this.loadLive = loadLive; // () => precios de ahora de una fuente oficial alternativa (Geoportal…); se prueba en segundo plano
    this.liveAfterMs = liveAfterMs;
    this.upgrading = null;
    this.backupOrigin = null; // de dónde sacó la copia de GitHub sus precios: 'ministerio', 'geoportal', 'excel'…
    this.backupError = null; // por qué no se ha podido usar la reserva (para diagnosticar desde /api/status)
    this.backupVia = null; // de dónde vienen los precios de reserva: 'github' o 'geoportal'
    this.onPrev = onPrev; // (fecha, estaciones) cuando se descargan los precios de ayer
    this.loadPrev = loadPrev; // (Date) => respuesta en bruto de los precios de ese día
    this.prevCacheFile = prevCacheFile;
    this.prev = null; // { date, byId: Map(id -> prices) } con los precios de ayer
    this.loadingPrev = null;
    this.cacheFile = cacheFile;
    this.refreshMs = refreshMs;
    this.source = source;
    this.log = logger;
    this.stations = [];
    this.byId = new Map();
    this.fecha = null;
    this.updatedAt = null;
    this.fetchedAt = null;
    this.lastError = null;
    this.refreshing = null;
    this.timer = null;
  }

  get ready() {
    return this.stations.length > 0;
  }

  setData({ fecha, updatedAt, stations }, fetchedAt = new Date().toISOString()) {
    this.stations = stations;
    this.byId = new Map(stations.map((s) => [s.id, s]));
    this.fecha = fecha;
    this.updatedAt = updatedAt;
    this.fetchedAt = fetchedAt;
  }

  async loadCache() {
    if (!this.cacheFile) return false;
    try {
      const data = JSON.parse(await readFile(this.cacheFile, 'utf8'));
      if (Array.isArray(data.stations) && data.stations.length) {
        this.setData(data, data.fetchedAt);
        this.log.info?.(`Caché cargada: ${data.stations.length} estaciones (${data.fecha})`);
        return true;
      }
    } catch {
      /* sin caché */
    }
    return false;
  }

  async saveCache() {
    if (!this.cacheFile) return;
    await mkdir(dirname(this.cacheFile), { recursive: true });
    const tmp = `${this.cacheFile}.tmp`;
    await writeFile(
      tmp,
      JSON.stringify({ fecha: this.fecha, updatedAt: this.updatedAt, fetchedAt: this.fetchedAt, stations: this.stations }),
    );
    await rename(tmp, this.cacheFile);
  }

  /** Descarga los datos de nuevo (las llamadas simultáneas comparten petición). */
  refresh() {
    if (this.refreshing) return this.refreshing;
    this.refreshing = (async () => {
      const t0 = Date.now();
      try {
        const parsed = parseResponse(await this.load());
        if (!parsed.stations.length) throw new Error('La API no devolvió estaciones');
        this.setData(parsed);
        this.usingBackup = false;
        this.backupVia = null;
        this.backupOrigin = null;
        this.backupError = null;
        this.lastError = null;
        this.log.info?.(`Precios actualizados: ${parsed.stations.length} estaciones (${parsed.fecha}) en ${Date.now() - t0} ms`);
        await this.saveCache().catch((e) => this.log.warn?.(`No se pudo guardar la caché: ${e.message}`));
        this.ensurePrev().catch(() => {});
      } catch (err) {
        this.lastError = { message: err.message, at: new Date().toISOString() };
        this.log.error?.(`Error al actualizar precios: ${err.message}`);
        // Los precios de ayer no dependen de que hoy responda el Ministerio: con él caído salen del histórico propio.
        // (Antes solo se pedían tras una descarga buena y, con el Ministerio caído todo el día, faltaban.)
        this.ensurePrev().catch(() => {});
        if (await this.useBackup()) return;
        throw err;
      } finally {
        this.refreshing = null;
      }
    })();
    return this.refreshing;
  }

  /**
   * El Ministerio ha fallado: prueba la copia de GitHub. Solo se usa si no hay nada o si es más reciente que lo
   * que ya tenemos (nunca pisa precios buenos con otros más viejos). Devuelve true si la ha cargado.
   */
  async useBackup() {
    if (!this.loadBackup) return false;
    try {
      const copia = await this.loadBackup();
      const mine = this.fetchedAt ? Date.parse(this.fetchedAt) : 0;
      if (this.ready && !(Date.parse(copia.fetchedAt) > mine)) {
        this.upgradeInBackground(); // la misma copia de antes: se sigue intentando mejorarla
        return false;
      }
      this.setData(copia, copia.fetchedAt);
      this.usingBackup = true;
      this.backupVia = copia.via ?? 'github';
      this.backupOrigin = copia.origen ?? null;
      this.backupError = null;
      this.log.warn?.(`Ministerio sin respuesta: usando la reserva «${this.backupVia}» (${copia.stations.length} estaciones, ${copia.fecha})`);
      // Con una copia que ya tiene sus minutos, se sigue intentando una fuente en directo sin hacer esperar a nadie.
      if (copia.via === 'github') this.upgradeInBackground();
      return true;
    } catch (err) {
      this.backupError = { message: err.message, at: new Date().toISOString() };
      this.log.warn?.(`Tampoco se pudo leer la reserva de precios: ${err.message}`);
      return false;
    }
  }

  /**
   * La reserva en uso es una copia con más de `liveAfterMs`: se prueba en segundo plano una fuente oficial en directo
   * (Geoportal…) y, si trae precios más nuevos, sustituye a la copia. No bloquea ni lanza dos a la vez.
   */
  upgradeInBackground(now = Date.now()) {
    if (!this.loadLive || this.upgrading || !this.usingBackup || this.backupVia !== 'github') return null;
    if (now - Date.parse(this.fetchedAt) <= this.liveAfterMs) return null;
    this.upgrading = (async () => {
      try {
        const live = await this.loadLive();
        // Mientras se bajaba (puede tardar minutos), el Ministerio puede haber vuelto: entonces no se pisa.
        if (this.usingBackup && this.backupVia === 'github' && Date.parse(live.fetchedAt) > Date.parse(this.fetchedAt ?? 0)) {
          this.setData(live, live.fetchedAt);
          this.usingBackup = true;
          this.backupVia = live.via ?? 'geoportal';
          this.backupOrigin = live.origen ?? null;
          this.backupError = null;
          this.log.info?.(`Precios en directo desde «${this.backupVia}» (${live.stations.length} estaciones, ${live.fecha})`);
        }
      } catch (err) {
        this.backupError = { message: `en directo: ${err.message}`, at: new Date().toISOString() };
        this.log.warn?.(`No se pudo mejorar la copia con una fuente en directo: ${err.message}`);
      } finally {
        this.upgrading = null;
      }
    })();
    return this.upgrading;
  }

  /**
   * Descarga de nuevo si los datos tienen más de `minAgeMs` (botón «Actualizar»
   * de la app). Como mucho una descarga cada `minAgeMs`, aunque falle, para no
   * martillear al Ministerio. Devuelve true si se intentó.
   */
  async refreshIfOlder(minAgeMs = 5 * 60 * 1000, now = Date.now()) {
    const last = Math.max(
      this.fetchedAt ? Date.parse(this.fetchedAt) : 0,
      this.lastAttemptAt ?? 0,
    );
    if (!this.refreshing && now - last < minAgeMs) return false;
    this.lastAttemptAt = now;
    await this.refresh().catch(() => {});
    return true;
  }

  async init() {
    const hadCache = await this.loadCache();
    const first = this.refresh().catch(() => {});
    // Si no hay caché hay que esperar a la primera descarga.
    if (!hadCache) await first;
    if (this.refreshMs > 0) {
      this.timer = setInterval(() => this.refresh().catch(() => {}), this.refreshMs);
      this.timer.unref?.();
      // Mientras no haya ningún dato, reintenta cada minuto.
      this.retryTimer = setInterval(() => {
        if (!this.ready) this.refresh().catch(() => {});
      }, Math.min(60_000, this.refreshMs));
      this.retryTimer.unref?.();
    }
  }

  /** Precios de ayer de una estación (o null si aún no se han descargado). */
  prevFor(id) {
    return this.prev?.byId.get(id) ?? null;
  }

  /**
   * Descarga (una vez al día) los precios de ayer de todas las estaciones,
   * para mostrar si el precio ha subido o bajado.
   */
  ensurePrev(now = new Date()) {
    if (!this.loadPrev) return Promise.resolve();
    const date = madridDate(now, -1);
    if (this.prev?.date === date) return Promise.resolve();
    if (this.loadingPrev) return this.loadingPrev;
    this.loadingPrev = (async () => {
      try {
        const file = this.prevCacheFile?.(date);
        if (file) {
          try {
            const d = JSON.parse(await readFile(file, 'utf8'));
            if (d.date === date) {
              this.prev = { date, byId: new Map(Object.entries(d.prices)) };
              return;
            }
          } catch { /* sin caché de ayer */ }
        }
        const t0 = Date.now();
        const [y, m, dd] = date.split('-').map(Number);
        const res = await this.loadPrev(new Date(y, m - 1, dd, 12), date);
        if (res && !res.ListaEESSPrecio && res.prices && typeof res.prices === 'object') {
          // Ya preparados ({ date, prices }): el histórico propio de la copia, cuando el Ministerio no responde.
          this.prev = { date, byId: new Map(Object.entries(res.prices)) };
        } else {
          const parsed = parseResponse(res);
          this.prev = { date, byId: new Map(parsed.stations.map((s) => [s.id, s.prices])) };
          try { this.onPrev?.(date, parsed.stations); } catch { /* no debe romper la descarga */ }
        }
        this.log.info?.(`Precios de ayer (${date}): ${this.prev.byId.size} estaciones en ${Date.now() - t0} ms`);
        if (file) {
          await mkdir(dirname(file), { recursive: true });
          await writeFile(file, JSON.stringify({ date, prices: Object.fromEntries(this.prev.byId) })).catch(() => {});
        }
      } catch (err) {
        this.log.warn?.(`No se pudieron descargar los precios de ayer: ${err.message}`);
      } finally {
        this.loadingPrev = null;
      }
    })();
    return this.loadingPrev;
  }

  stop() {
    if (this.timer) clearInterval(this.timer);
    if (this.retryTimer) clearInterval(this.retryTimer);
  }

  status() {
    return {
      source: this.source,
      ready: this.ready,
      count: this.stations.length,
      fecha: this.fecha,
      updatedAt: this.updatedAt,
      fetchedAt: this.fetchedAt,
      lastError: this.lastError,
      // Los precios que se ven no son de la última descarga buena del Ministerio (falla ahora o vienen de la copia).
      stale: this.ready && !!this.lastError,
      usingBackup: this.usingBackup,
      backupVia: this.usingBackup ? this.backupVia : null,
      backupOrigin: this.usingBackup ? this.backupOrigin : null,
      backupError: this.usingBackup ? null : this.backupError,
      prevDate: this.prev?.date ?? null,
    };
  }

  /** Carburantes presentes en los datos y cuántas estaciones los venden. */
  fuelCounts() {
    const counts = {};
    for (const s of this.stations) for (const k of Object.keys(s.prices)) counts[k] = (counts[k] ?? 0) + 1;
    return counts;
  }
}
