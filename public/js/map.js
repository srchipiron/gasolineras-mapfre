// Mapa con Leaflet + OpenStreetMap.

import { priceLevel } from '/shared/ranking.js';
import { spreadPins, declutterLabels } from '/shared/pins.js';
import { num3, esc } from './format.js';
import { brandStyle } from '/shared/marcas.js';
import { VISTA_KEY, vistaInicial } from './vista-mapa.js';

export function createMap(el, { onSelect, onHover = () => {}, onPick = null }) {
  const L = window.L;
  if (!L) {
    el.innerHTML = '<p class="map-error">No se pudo cargar el mapa.</p>';
    return { showResults() {}, showRoute() {}, showUser() {}, focus() {}, highlight() {}, invalidate() {}, clearRoute() {} };
  }
  // En el ordenador (ratón), doble clic en el mapa = buscar desde ese punto. En el móvil el doble toque sigue acercando.
  const pickByDblClick = !!onPick && !!window.matchMedia?.('(hover: hover) and (pointer: fine)').matches;
  const map = L.map(el, { zoomControl: true, attributionControl: true, zoomSnap: 0.25, doubleClickZoom: !pickByDblClick }).setView(...vistaInicial());
  // Se recuerda dónde quedó el mapa: al abrir la app empieza ahí y no en toda
  // España (antes pintaba España y saltaba a tu zona: dos tandas de mapa).
  map.on('moveend', () => {
    const c = map.getCenter();
    try { localStorage.setItem(VISTA_KEY, JSON.stringify({ lat: +c.lat.toFixed(5), lon: +c.lng.toFixed(5), zoom: map.getZoom() })); } catch { /* sin espacio o privado */ }
  });
  if (pickByDblClick) map.on('dblclick', (e) => onPick(e.latlng.lat, e.latlng.lng));
  // Mapa de OpenStreetMap. Sus servidores exigen el origen de la web
  // (Referer). En modo oscuro se oscurece con un filtro CSS (ver app.css):
  // los proveedores con mapa oscuro propio, como CARTO, piden clave de API.
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    referrerPolicy: 'strict-origin-when-cross-origin',
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
  }).addTo(map);

  // Leyenda plegable.
  const legend = L.control({ position: 'bottomleft' });
  legend.onAdd = () => {
    const div = L.DomUtil.create('div', 'map-legend');
    div.innerHTML = `<details>
      <summary>Leyenda</summary>
      <ul>
        <li><span class="sw cheap"></span> Barata · <span class="sw mid"></span> Media · <span class="sw expensive"></span> Cara</li>
        <li><span class="sw mapfre"></span> 🍀 En la lista oficial de Club MAPFRE (da tréboles)</li>
        <li><span class="sw dot"></span> Más gasolineras: acerca el mapa para ver su precio</li>
      </ul></details>`;
    L.DomEvent.disableClickPropagation(div);
    return div;
  };
  legend.addTo(map);

  const markerLayer = L.layerGroup().addTo(map);
  const areaLayer = L.layerGroup().addTo(map);
  const routeLayer = L.layerGroup().addTo(map);
  const byId = new Map();
  let userMarker = null;
  let hl = null;
  let current = { results: [], summary: null };
  let zoomDibujado = null; // a qué zoom están colocados los pines
  // Lo que pone el pin: el precio del surtidor (el 🍀 dice si da tréboles).
  const precioPin = (r) => r.price;

  // Para que el mapa se pueda leer, solo llevan etiqueta de precio las más
  // baratas; el resto es un punto de color. Con zoom cercano, todas.
  const LABEL_LIMIT = window.innerWidth < 600 ? 15 : 30;
  const LABEL_ALL_ZOOM = 15;

  // Tamaño y ancla [ancho, alto, ancla vertical] de cada tipo de pin.
  const PIN = [64, 26, 30];
  const PIN_LOGO = [84, 26, 30]; // con el logotipo de la marca delante del precio
  const DOT = [14, 14, 7];
  const pinSize = (r, labelled) => (!labelled ? DOT : brandStyle(r.station.brand).tile ? PIN_LOGO : PIN);

  function icon(r, summary, { best, labelled, dy = 0 }) {
    const level = priceLevel(r.price, summary);
    const flags = [level, r.mapfre ? 'mapfre' : '', r.mapfre && r.approx ? 'approx' : '', best ? 'top' : '', r.open === false ? 'closed' : '', dy ? 'moved' : ''];
    const [w, h, ay] = pinSize(r, labelled);
    // Si se ha apartado para no tapar a otra muy cercana, el ancla se corre
    // (dy > 0: el pin se dibuja más abajo de su punto).
    const anchor = [w / 2, ay - dy];
    if (!labelled) {
      return L.divIcon({
        className: 'pin-wrap',
        html: `<div class="${['dot', ...flags].filter(Boolean).join(' ')}"></div>`,
        iconSize: [w, h],
        iconAnchor: anchor,
      });
    }
    const label = num3(precioPin(r));
    const { tile } = brandStyle(r.station.brand);
    const logo = tile ? `<img class="pin-logo" src="${esc(tile)}" alt="" decoding="async">` : '';
    return L.divIcon({
      className: 'pin-wrap',
      html: `<div class="${['pin', ...flags].filter(Boolean).join(' ')}">${logo}${r.mapfre ? '<i aria-hidden="true">🍀</i>' : ''}${esc(label)}</div>`,
      iconSize: [w, h],
      iconAnchor: anchor,
    });
  }

  function drawMarkers(zoom = map.getZoom()) {
    const { results, summary } = current;
    zoomDibujado = zoom;
    markerLayer.clearLayers();
    byId.clear();
    hl = null;
    const bestId = summary?.bestEffective?.station.id;
    const bestMapfreId = summary?.bestMapfre?.station.id;
    const byPrice = results.slice().sort((a, b) => precioPin(a) - precioPin(b));
    const labelAll = zoom >= LABEL_ALL_ZOOM;
    // Se destaca la que te aconseja la app (según el modo); si no hay, las mejores.
    const recId = summary?.recommended?.station.id;
    // Y las paradas del plan de repostaje de la ruta.
    const isBest = (r) => summary?.planIds?.has(r.station.id) || (recId ? r.station.id === recId : r.station.id === bestId || r.station.id === bestMapfreId);
    const info = byPrice.map((r, i) => ({ r, i, best: isBest(r), labelled: labelAll || i < LABEL_LIMIT || isBest(r) }));
    // Las gasolineras casi pegadas (una a cada lado de la autovía…) se apartan
    // para que no quede ninguna escondida debajo de otra. Se colocan primero
    // la aconsejada, luego las que llevan precio y luego los puntos.
    const order = info.slice().sort((a, b) => b.best - a.best || b.labelled - a.labelled || a.i - b.i);
    const pts = order.map(({ r }) => map.project([r.station.lat, r.station.lon], zoom));
    const geom = (o, k, labelled) => {
      const [w, h, ay] = pinSize(o.r, labelled);
      return { x: pts[k].x, y: pts[k].y, w, h, ay, lat: o.r.station.lat, lon: o.r.station.lon };
    };
    // Con poco zoom muchas etiquetas caen unas encima de otras: solo se deja
    // la de la más barata de cada grupo y el resto queda como punto.
    const shown = declutterLabels(order.map((o, k) => ({ ...geom(o, k, true), labelled: o.labelled, keep: o.best })));
    order.forEach((o, k) => { o.labelled = shown[k]; });
    const dys = spreadPins(order.map((o, k) => geom(o, k, o.labelled)));
    order.forEach((o, k) => { o.dy = dys[k]; });
    // Se dibujan de cara a barata para que las baratas queden encima.
    for (let i = info.length - 1; i >= 0; i--) {
      const { r, best, labelled, dy } = info[i];
      const m = L.marker([r.station.lat, r.station.lon], {
        icon: icon(r, summary, { best, labelled, dy }),
        title: `${r.station.brand} · ${num3(precioPin(r))} €`,
        riseOnHover: true,
        zIndexOffset: best ? 2000 : labelled ? 1000 - i : 0,
      });
      m.on('click', () => onSelect(r));
      m.on('mouseover', () => onHover(r.station.id));
      m.on('mouseout', () => onHover(null));
      m.addTo(markerLayer);
      byId.set(r.station.id, m);
    }
  }

  // Con cada zoom cambia qué pines se tocan: se vuelven a colocar.
  map.on('zoomend', () => { if (map.getZoom() !== zoomDibujado) drawMarkers(); });

  return {
    showResults(results, summary, { center, radiusKm, fit = true } = {}) {
      areaLayer.clearLayers();
      current = { results, summary };
      // Si se va a reencuadrar, los pines se colocan ya para el zoom al que va a quedar el mapa: así no se
      // dibujan dos veces (una al zoom de antes y otra al terminar de acercarse).
      let cuadro = null;
      if (fit && center && radiusKm) cuadro = [L.latLng(center.lat, center.lon).toBounds(radiusKm * 2000), 10];
      else if (fit && results.length) cuadro = [L.latLngBounds(results.map((r) => [r.station.lat, r.station.lon])), 30];
      drawMarkers(cuadro && map.getSize().x ? map.getBoundsZoom(cuadro[0], false, L.point(cuadro[1] * 2, cuadro[1] * 2)) : map.getZoom());
      if (center && radiusKm) {
        L.circle([center.lat, center.lon], {
          radius: radiusKm * 1000,
          color: '#14804a',
          weight: 1,
          fillOpacity: 0.04,
          interactive: false,
        }).addTo(areaLayer);
      }
      if (cuadro) map.fitBounds(cuadro[0], { padding: [cuadro[1], cuadro[1]] });
    },
    showRoute(polyline) {
      routeLayer.clearLayers();
      if (!polyline?.length) return;
      const line = L.polyline(polyline, { color: '#2563eb', weight: 5, opacity: 0.75 }).addTo(routeLayer);
      L.circleMarker(polyline[0], { radius: 7, color: '#fff', weight: 2, fillColor: '#2563eb', fillOpacity: 1 }).addTo(routeLayer);
      L.circleMarker(polyline[polyline.length - 1], { radius: 7, color: '#fff', weight: 2, fillColor: '#dc2626', fillOpacity: 1 }).addTo(routeLayer);
      map.fitBounds(line.getBounds(), { padding: [30, 30] });
    },
    clearRoute() {
      routeLayer.clearLayers();
    },
    showUser(lat, lon) {
      if (userMarker) userMarker.remove();
      userMarker = L.circleMarker([lat, lon], {
        radius: 8, color: '#fff', weight: 3, fillColor: '#2563eb', fillOpacity: 1, interactive: false,
      }).addTo(map);
    },
    // Resalta en el mapa la gasolinera que tienes debajo del ratón en la lista.
    highlight(id) {
      if (hl) {
        hl.getElement()?.classList.remove('hl');
        hl.setZIndexOffset(hl.options.baseZ ?? 0);
        hl = null;
      }
      const m = id && byId.get(id);
      if (!m) return;
      m.options.baseZ ??= m.options.zIndexOffset;
      m.setZIndexOffset(9000);
      m.getElement()?.classList.add('hl');
      hl = m;
    },
    focus(id) {
      const m = byId.get(id);
      if (!m) return;
      map.setView(m.getLatLng(), Math.max(map.getZoom(), 15), { animate: true });
    },
    invalidate() {
      map.invalidateSize();
    },
  };
}
