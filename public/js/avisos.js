// Avisos de precio con la app cerrada: activar, guardar la configuración para
// el service worker y probar. Solo Android con la app instalada (Chrome deja
// revisar en segundo plano cada pocas horas); en iPhone no existe.

import { configAvisos } from '/shared/avisos.js';

const CACHE = 'gm-avisos';
const CONFIG_URL = '/__avisos/config.json';
const ETIQUETA = 'precios-favoritas';
const CADA_MS = 3 * 3600 * 1000; // el navegador decide; como mucho, cada 3 h

export const soportado = () => 'serviceWorker' in navigator && typeof ServiceWorkerRegistration !== 'undefined'
  && 'periodicSync' in ServiceWorkerRegistration.prototype && 'Notification' in window;

export async function guardarConfig(datos) {
  if (!('caches' in window)) return;
  const cfg = configAvisos(datos);
  const c = await caches.open(CACHE);
  await c.put(CONFIG_URL, new Response(JSON.stringify(cfg), { headers: { 'Content-Type': 'application/json' } }));
  return cfg;
}

/** Pide permiso de notificaciones y registra la revisión periódica. Devuelve 'ok' o el motivo. */
export async function activar() {
  if (!soportado()) return 'no-soportado';
  const permiso = await Notification.requestPermission();
  if (permiso !== 'granted') return 'sin-notificaciones';
  const reg = await navigator.serviceWorker.ready;
  try {
    const p = await navigator.permissions.query({ name: 'periodic-background-sync' });
    if (p.state !== 'granted') return 'sin-instalar';
  } catch { /* algunos navegadores no lo preguntan */ }
  await reg.periodicSync.register(ETIQUETA, { minInterval: CADA_MS });
  return 'ok';
}

export async function desactivar() {
  if (!soportado()) return;
  const reg = await navigator.serviceWorker.ready;
  await reg.periodicSync.unregister(ETIQUETA).catch(() => {});
}

/** Revisa ahora mismo (lo mismo que hará el service worker solo). Devuelve cuántos avisos ha dado. */
export function probar() {
  return new Promise((resolve, reject) => {
    const sw = navigator.serviceWorker?.controller;
    if (!sw) { reject(new Error('La app aún no está lista: recárgala y vuelve a probar')); return; }
    const t = setTimeout(() => reject(new Error('No contesta: prueba con conexión')), 20000);
    const oir = (e) => {
      if (e.data?.tipo !== 'avisos-revisados') return;
      clearTimeout(t);
      navigator.serviceWorker.removeEventListener('message', oir);
      if (e.data.error) reject(new Error(e.data.error)); else resolve(e.data.n);
    };
    navigator.serviceWorker.addEventListener('message', oir);
    sw.postMessage({ tipo: 'revisar-avisos' });
  });
}
