// El mapa dibuja los marcadores una sola vez por búsqueda (antes: una al zoom viejo, que se tiraba, y otra al
// cambiar el zoom; con 400 gasolineras se notaba en el móvil). Se carga public/js/map.js con un Leaflet de mentira.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const origen = new URL('../public/js/map.js', import.meta.url);
const codigo = readFileSync(origen, 'utf8').replace(/from '(\/shared\/|\.\/)([^']+)'/g,
  (_, base, fichero) => `from '${new URL(base === './' ? `./${fichero}` : `../../shared/${fichero}`, origen).href}'`);
const { createMap } = await import(`data:text/javascript,${encodeURIComponent(codigo)}`);

/** Lo justo de Leaflet: un mapa con zoom que avisa con «zoomend» al cambiar, y la cuenta de marcadores creados. */
function leaflet() {
  const cuenta = { marcadores: 0 };
  const oyentes = {};
  let zoom = 6;
  let destino = 10;
  const nada = new Proxy(function () {}, { get: (_, k) => (k === 'then' ? undefined : nada), apply: () => nada });
  const map = {
    setView() { return map; },
    on(ev, f) { (oyentes[ev] ??= []).push(f); },
    getZoom: () => zoom,
    getSize: () => ({ x: 390, y: 320 }),
    getBoundsZoom: () => destino,
    fitBounds() { map.ponerZoom(destino); },
    ponerZoom(z) { if (z === zoom) return; zoom = z; for (const f of oyentes.zoomend ?? []) f(); },
    project: ([lat, lon]) => ({ x: lon * 100, y: lat * 100 }),
  };
  const capa = () => ({ addTo() { return this; }, clearLayers() {} });
  globalThis.window = {
    innerWidth: 390,
    L: {
      map: () => map,
      layerGroup: capa,
      tileLayer: capa,
      control: () => ({ addTo() {} }),
      latLng: () => ({ toBounds: () => ({}) }),
      latLngBounds: () => ({}),
      point: (x, y) => ({ x, y }),
      circle: capa,
      divIcon: () => ({}),
      marker: () => { cuenta.marcadores += 1; return { on() {}, addTo() {} }; },
      DomUtil: nada,
      DomEvent: nada,
    },
  };
  return { map, cuenta, vaA: (z) => { destino = z; } };
}

const gasolineras = (n) => Array.from({ length: n }, (_, i) => ({
  price: 1.4 + i / 1000, mapfre: false, open: true, station: { id: String(i), brand: 'Repsol', lat: 40 + i / 100, lon: -3 - i / 100 },
}));

test('mapa: una búsqueda que cambia el zoom dibuja cada marcador una sola vez', () => {
  const { map, cuenta, vaA } = leaflet();
  const mapa = createMap({}, { onSelect() {} });
  const busqueda = { center: { lat: 40, lon: -3 }, radiusKm: 10 };
  mapa.showResults(gasolineras(20), {}, busqueda);
  assert.equal(cuenta.marcadores, 20);
  vaA(8);
  mapa.showResults(gasolineras(50), {}, { ...busqueda, radiusKm: 50 });
  assert.equal(cuenta.marcadores, 70);
  // Si el usuario acerca o aleja el mapa, se vuelven a colocar.
  map.ponerZoom(12);
  assert.equal(cuenta.marcadores, 120);
  // Y sin reencuadrar (refresco de la lista) se dibujan una vez, al zoom que haya.
  mapa.showResults(gasolineras(50), {}, { ...busqueda, fit: false });
  assert.equal(cuenta.marcadores, 170);
});
