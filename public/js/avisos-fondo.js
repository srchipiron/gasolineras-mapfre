// Avisos de precio aunque no abras la app (Android, app instalada).
// El service worker lo carga con importScripts (por eso no es un módulo) y,
// cada pocas horas, el navegador le deja revisar las favoritas con precio
// objetivo leyendo la copia de precios de GitHub. Si alguna está por debajo,
// enseña una notificación. Nada sale del móvil: solo se descargan precios.
//
// La app guarda en la caché AVISOS_CACHE la configuración (favoritas con su
// objetivo y el % de tréboles de los próximos días, calculado con las reglas
// de shared/treboles.js), y el service worker apunta ahí lo ya avisado.

(function (raiz) {
  const AVISOS_CACHE = 'gm-avisos';
  const CONFIG_URL = '/__avisos/config.json';
  const HECHOS_URL = '/__avisos/hechos.json';
  const ETIQUETA = 'precios-favoritas';
  const TESELAS = 'https://raw.githubusercontent.com/srchipiron/gasolineras-mapfre/datos/teselas/';
  const GRADOS = 0.5; // igual que TESELA_GRADOS de shared/cerca.js (un test lo vigila)

  const claveTesela = (lat, lon) => `${Math.floor(lat / GRADOS)}_${Math.floor(lon / GRADOS)}`;

  const diaISO = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

  /** % de tréboles de una favorita ese día (el último conocido si la app lleva días sin abrirse). */
  function pctDelDia(fav, iso) {
    if (fav.pcts && fav.pcts[iso] != null) return fav.pcts[iso];
    return fav.pctNormal ?? 0;
  }

  // Como precioDe de shared/fuels.js (este fichero no puede importar módulos): «gasolina» = la 95 o la 98 más barata.
  const precioDe = (prices, fuel) => {
    if (fuel !== 'gasolina') return prices?.[fuel];
    const v = ['g95e5', 'g98e5'].map((k) => prices?.[k]).filter((x) => x != null);
    return v.length ? Math.min(...v) : undefined;
  };
  const euros = (n) => `${n.toFixed(3).replace('.', ',')} €`;

  /**
   * Revisa las favoritas con objetivo contra las teselas descargadas.
   * Devuelve los avisos nuevos y lo ya avisado actualizado (un aviso por
   * gasolinera y precio: si sigue igual, no se repite; si vuelve a subir, se olvida).
   */
  function revisar(config, teselas, hechos = {}, ahora = new Date()) {
    const iso = diaISO(ahora);
    const avisos = [];
    const nuevos = {};
    for (const fav of config?.favs ?? []) {
      if (fav.target == null) continue;
      const tesela = teselas[claveTesela(fav.lat, fav.lon)];
      const st = tesela?.stations?.find((s) => s.id === fav.id);
      const precio = precioDe(st?.prices, config.fuel);
      if (precio == null) continue;
      const pct = pctDelDia(fav, iso);
      const efectivo = Math.round(precio * (1 - (pct / 100) * (config.trebolValue ?? 1)) * 1000) / 1000;
      if (efectivo > fav.target) continue;
      nuevos[fav.id] = efectivo;
      if (hechos[fav.id] === efectivo) continue;
      avisos.push({
        id: fav.id,
        titulo: `🔔 ${fav.brand} baja de tu precio`,
        // Siempre el precio del surtidor; si baja de tu aviso gracias a los tréboles, se dice entre paréntesis.
        texto: `${fav.address}${fav.locality ? `, ${fav.locality}` : ''}: ${euros(precio)}${pct > 0 && efectivo < precio ? ` (${euros(efectivo)} con tréboles)` : ''} (tu aviso: ${euros(fav.target)}).`,
        efectivo,
      });
    }
    return { avisos, hechos: nuevos };
  }

  /** Lo que hace el service worker en cada revisión. */
  async function revisarEnFondo({ caches, fetch, mostrar }) {
    const cache = await caches.open(AVISOS_CACHE);
    const r = await cache.match(CONFIG_URL);
    if (!r) return [];
    const config = await r.json();
    if (!config.activo || !(config.favs ?? []).some((f) => f.target != null)) return [];
    const claves = [...new Set(config.favs.filter((f) => f.target != null).map((f) => claveTesela(f.lat, f.lon)))];
    const teselas = {};
    await Promise.all(claves.map(async (k) => {
      try {
        const res = await fetch(`${TESELAS}${k}.json`, { cache: 'no-store' });
        if (res.ok) teselas[k] = await res.json();
      } catch { /* sin conexión: la próxima vez */ }
    }));
    const h = await cache.match(HECHOS_URL);
    const hechos = h ? await h.json() : {};
    const out = revisar(config, teselas, hechos);
    for (const a of out.avisos) await mostrar(a);
    await cache.put(HECHOS_URL, new Response(JSON.stringify(out.hechos), { headers: { 'Content-Type': 'application/json' } }));
    return out.avisos;
  }

  raiz.AvisosFondo = { AVISOS_CACHE, CONFIG_URL, HECHOS_URL, ETIQUETA, GRADOS, claveTesela, diaISO, pctDelDia, revisar, revisarEnFondo };
})(typeof self !== 'undefined' ? self : globalThis);
