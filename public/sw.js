// Service worker: la app funciona sin conexión con los últimos datos vistos.

importScripts('/js/avisos-fondo.js'); // avisos de precio con la app cerrada

const VERSION = 'v115';
const SHELL_CACHE = `shell-${VERSION}`;
const API_CACHE = `api-${VERSION}`;
// Todo lo que hace falta para usar la app sin conexión, logotipos de las marcas incluidos.
const SHELL = [
  '/',
  '/index.html',
  '/data/adheridas.json',
  '/manifest.webmanifest',
  '/css/app.css',
  '/js/app.js',
  '/js/atras.js',
  '/js/api.js',
  '/js/chart.js',
  '/js/format.js',
  '/js/map.js',
  '/js/vista-mapa.js',
  '/js/recientes.js',
  '/js/vuelta.js',
  '/js/filtros.js',
  '/js/avisos-fondo.js',
  '/js/avisos.js',
  '/js/render.js',
  '/js/store.js',
  '/js/pump.js',
  '/js/theme.js',
  '/js/views/card.js',
  '/js/views/favorites.js',
  '/js/views/trend.js',
  '/js/views/backup.js',
  '/js/install.js',
  '/js/views/log.js',
  '/js/views/refuel.js',
  '/js/views/settings.js',
  '/js/views/sincronizar.js',
  '/js/sync.js',
  '/js/toast.js',
  '/shared/capturar.js',
  '/shared/conexion.js',
  '/shared/carnet.js',
  '/shared/changelog.js',
  '/shared/backup.js',
  '/shared/sincronizar.js',
  '/shared/fuels.js',
  '/shared/geo.js',
  '/shared/geocode.js',
  '/shared/horario.js',
  '/shared/modo.js',
  '/shared/objetivo.js',
  '/shared/ics.js',
  '/shared/locator.js',
  '/shared/pins.js',
  '/shared/plan.js',
  '/shared/track.js',
  '/shared/provincias.js',
  '/shared/ranking.js',
  '/shared/descuentos.js',
  '/shared/treboles.js',
  '/shared/vehiculos.js',
  '/shared/consumo.js',
  '/shared/ahorro.js',
  '/shared/marcas.js',
  '/shared/viaje.js',
  '/shared/cerca.js',
  '/shared/avisos.js',
  '/js/bienvenida.js',
  '/vendor/leaflet/leaflet.js',
  '/vendor/leaflet/leaflet.css',
  '/vendor/qrcode/qrcode.js',
  '/vendor/jsbarcode/JsBarcode.all.min.js',
  '/icons/icon.svg',
  '/icons/icon-192.png',
  '/icons/icon-180.png',
  '/img/marcas/repsol.svg',
  '/img/marcas/bp.svg',
  '/img/marcas/shell.svg',
  '/img/marcas/galp.svg',
  '/img/marcas/avia.svg',
  '/img/marcas/esso.svg',
  '/img/marcas/q8.svg',
  '/img/marcas/moeve.svg',
  '/img/marcas/cepsa.svg',
  '/img/marcas/cepsa-sq.png',
  '/img/marcas/leclerc.svg',
  '/img/marcas/leclerc-sq.png',
  '/img/marcas/costco.svg',
  '/img/marcas/eni.svg',
  '/img/marcas/eni-sq.png',
  '/img/marcas/plenergy.png',
  '/img/marcas/petroprix.png',
  '/img/marcas/disa.svg',
  '/img/marcas/eroski.svg',
  '/img/marcas/eroski-sq.png',
  '/img/marcas/petronor.png',
  '/img/marcas/petronor-sq.png',
  '/img/marcas/alcampo.png',
  '/img/marcas/alcampo-sq.png',
  '/img/marcas/ballenoil.png',
  '/img/marcas/ballenoil-sq.png',
  '/img/marcas/naturgy.svg',
  '/img/marcas/naturgy-sq.png',
  '/img/marcas/tamoil.svg',
  '/img/marcas/carrefour.svg',
];

self.addEventListener('install', (event) => {
  // cache: 'reload' evita copiar ficheros viejos de la caché HTTP del navegador.
  event.waitUntil(
    caches.open(SHELL_CACHE)
      .then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: 'reload' }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== SHELL_CACHE && k !== API_CACHE && k !== self.AvisosFondo.AVISOS_CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

// Las respuestas de la API guardadas (búsquedas, rutas, históricos…) no crecen sin fin: se quedan las 150 últimas.
const MAX_API = 150;
async function recortar(cache) {
  const claves = await cache.keys();
  for (const k of claves.slice(0, Math.max(0, claves.length - MAX_API))) await cache.delete(k);
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin) return; // teselas del mapa: red
  if (url.pathname.startsWith('/api/adheridas/captura/')) return; // de un solo uso: nunca en caché

  if (url.pathname.startsWith('/api/')) {
    // Red primero; si no hay conexión, la última respuesta guardada.
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(API_CACHE).then((c) => c.put(req, copy).then(() => recortar(c)));
          }
          return res;
        })
        .catch(() => caches.match(req).then((r) => r || Response.json({ error: 'Sin conexión' }, { status: 503 }))),
    );
    return;
  }

  // Ficheros de la app: caché y actualización en segundo plano. Al abrir una página (accesos directos como
  // «/?accion=carnet», el toque en un aviso…) sin conexión, se sirve la app aunque la dirección lleve «?…».
  const navegando = req.mode === 'navigate';
  event.respondWith(
    caches.match(req, navegando ? { ignoreSearch: true } : undefined).then((cached) => {
      const network = fetch(req)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(SHELL_CACHE).then((c) => c.put(req, copy));
          }
          return res;
        })
        .catch(() => cached ?? (navegando ? caches.match('/index.html') : undefined))
        .then((r) => r ?? Response.error());
      return cached || network;
    }),
  );
});

// ---- Avisos de precio con la app cerrada (public/js/avisos-fondo.js) ----
const mostrarAviso = (a) => self.registration.showNotification(a.titulo, {
  body: a.texto, tag: `precio-${a.id}`, icon: '/icons/icon-192.png', badge: '/icons/icon-192.png',
  data: { url: '/?accion=favoritas' },
});
const revisarAvisos = () => self.AvisosFondo.revisarEnFondo({ caches, fetch: (u, o) => fetch(u, o), mostrar: mostrarAviso });

self.addEventListener('periodicsync', (event) => {
  if (event.tag === self.AvisosFondo.ETIQUETA) event.waitUntil(revisarAvisos().catch(() => {}));
});

// «Probar ahora» desde Ajustes de los avisos: revisa en el momento y contesta cuántos avisos ha dado.
self.addEventListener('message', (event) => {
  if (event.data?.tipo !== 'revisar-avisos') return;
  event.waitUntil(revisarAvisos()
    .then((avisos) => event.source?.postMessage({ tipo: 'avisos-revisados', n: avisos.length }))
    .catch((e) => event.source?.postMessage({ tipo: 'avisos-revisados', error: e.message })));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = event.notification.data?.url ?? '/';
  event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((ws) => {
    const w = ws.find((c) => new URL(c.url).origin === self.location.origin);
    if (w) { w.navigate(url).catch(() => {}); return w.focus(); }
    return self.clients.openWindow(url);
  }));
});
