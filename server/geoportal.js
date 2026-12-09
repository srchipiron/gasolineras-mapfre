// Segunda reserva de precios: el Geoportal de Gasolineras (geoportalgasolineras.es), la web oficial del propio
// Ministerio. Es la fuente de la que beben también otras apps: sin sesión, sin captcha, y devuelve toda España en una
// sola petición por carburante. Su API no está documentada (es la que usa su web): puede cambiar sin avisar, por eso
// solo se usa de reserva y todo lo que llega se valida.
//
// Particularidades (ver docs/taller/informes/2026-12-09-geoportal.md):
//  - un precio por gasolinera y por carburante: hay que pedir cada carburante por separado (~11 MB los grandes);
//  - falla con un 503 de Apache entre la mitad y cuatro de cada cinco veces (9/12/2026): se reintenta a los pocos
//    segundos, y lo que ya se ha descargado se guarda un rato para no empezar de cero en la vuelta siguiente;
//  - IMPORTANTE: cada petición va con `Connection: close`. Si se reutiliza la conexión, se queda pegada a un nodo
//    caído y TODOS los reintentos dan 503 (medido: 3 aciertos de 16 reutilizando y 15 de 16 con conexión nueva cada vez);
//  - el `id` de sus gasolineras es el IDEESS del Ministerio (mismas posiciones y precios que su API);
//  - no trae el id de provincia (se saca del código postal) ni el de municipio (sin gráfica de histórico).
// Si algún día contesta con un 403 o 429 (protección o límite) se PARA: no se insiste ni se rodea.

import { fetchJson, FetchError, mapLimit } from './http.js';
import { parseResponse } from './minetur.js';
import { buildCopia, USER_AGENT } from './copia.js';
import { FUEL_BY_KEY } from '../shared/fuels.js';
import { PROVINCIAS } from '../shared/provincias.js';

export const DEFAULT_GEOPORTAL_URL = 'https://geoportalgasolineras.es/geoportal/rest';

// idProducto del Geoportal -> clave de la app. `core`: sin estos dos no hay copia (con solo carburantes raros no sirve).
export const GEOPORTAL_FUELS = [
  { id: 4, key: 'gasoleoA', core: true },
  { id: 1, key: 'g95e5', core: true },
  { id: 3, key: 'g98e5' },
  { id: 5, key: 'gasoleoP' },
  { id: 20, key: 'g95e5p' },
  { id: 23, key: 'g95e10' },
  { id: 21, key: 'g98e10' },
  { id: 6, key: 'gasoleoB' },
  { id: 17, key: 'glp' },
  { id: 18, key: 'gnc' },
  { id: 19, key: 'gnl' },
  { id: 26, key: 'adblue' },
  { id: 27, key: 'dieselRenovable' },
  { id: 28, key: 'gasolinaRenovable' },
  { id: 8, key: 'biodiesel' },
  { id: 16, key: 'bioetanol' },
  { id: 24, key: 'gasolina95E25' },
  { id: 25, key: 'gasolina95E85' },
  { id: 22, key: 'hidrogeno' },
  { id: 31, key: 'biogasNaturalComprimido' },
  { id: 32, key: 'biogasNaturalLicuado' },
];

/** Cuerpo de la búsqueda tal como lo manda la web del Geoportal: todas las gasolineras de España con un carburante. */
export function searchBody(idProducto) {
  return {
    tipoEstacion: 'EESS', idProvincia: null, idMunicipio: '', idProducto: String(idProducto), rotulo: '',
    eessEconomicas: false, conPlanesDescuento: false, horarioInicial: '', horarioFinal: '', calle: '', numero: '',
    codPostal: '', tipoVenta: null, tipoServicio: null, idOperador: null, nombrePlan: '', idTipoDestinatario: null,
    x0: null, y0: null, x1: null, y1: null,
  };
}

const two = (n) => String(n).padStart(2, '0');

/** Fecha en hora peninsular, como la publica el Ministerio: "08/12/2026 01:07:00". */
export function fechaMinetur(date) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
    }).formatToParts(date).map((x) => [x.type, x.value]),
  );
  return `${p.day}/${p.month}/${p.year} ${p.hour}:${p.minute}:${p.second}`;
}

/** Código INE de provincia: los dos primeros números del código postal (01-52); si no, por el nombre. */
export function idProvincia(e) {
  const cp = String(e?.codPostal ?? '').trim();
  const code = cp.slice(0, 2);
  if (/^\d{5}$/.test(cp) && PROVINCIAS[code]) return code;
  // El Geoportal escribe «BALEARS (ILLES)», «PALMAS (LAS)», «VALENCIA / VALÈNCIA»: se comparan las palabras sin orden.
  const palabras = (s) => [...new Set(String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().split(/[^a-z]+/).filter(Boolean))].sort().join(' ');
  const n = palabras(e?.provincia);
  return n ? Object.keys(PROVINCIAS).find((k) => palabras(PROVINCIAS[k]) === n) ?? '' : '';
}

/** "09/12/2026" + "07:16" (hora peninsular) -> "09/12/2026 07:16:00", o null si no es una fecha. */
const fechaPrecio = (e) => (/^\d{2}\/\d{2}\/\d{4}$/.test(e?.fechaPvp ?? '') && /^\d{1,2}:\d{2}$/.test(e?.horaPvp ?? '') ? `${e.fechaPvp} ${two(e.horaPvp.split(':')[0])}:${e.horaPvp.split(':')[1]}:00` : null);
const orden = (f) => `${f.slice(6, 10)}${f.slice(3, 5)}${f.slice(0, 2)}${f.slice(11)}`; // para comparar fechas dd/mm/aaaa hh:mm:ss

/**
 * Junta las respuestas del Geoportal (una por carburante: { clave: [{ precio, estacion }] }) en una copia con el
 * formato de la caché (ver copia.js). La fecha de los datos es la del último precio publicado (nunca futura).
 */
export function convertGeoportal(porCarburante, now = new Date(), opts) {
  const porId = new Map();
  for (const [key, lista] of Object.entries(porCarburante)) {
    const field = FUEL_BY_KEY[key]?.field;
    if (!field) continue;
    for (const item of lista) {
      const e = item?.estacion;
      const precio = Number(item?.precio);
      if (!e || e.id == null || !Number.isFinite(precio) || precio <= 0) continue;
      const id = String(e.id);
      let raw = porId.get(id);
      if (!raw) {
        const prov = idProvincia(e);
        raw = {
          IDEESS: id, 'Rótulo': e.rotulo, 'Dirección': e.direccion, Localidad: e.localidad, Municipio: e.municipio,
          Provincia: PROVINCIAS[prov] ?? e.provincia, IDProvincia: prov, 'C.P.': e.codPostal,
          Latitud: String(e.coordenadaY_dec), 'Longitud (WGS84)': String(e.coordenadaX_dec), Horario: e.horario,
          'Tipo Venta': e.tipoVenta, Margen: e.margen, _fecha: fechaPrecio(e),
        };
        porId.set(id, raw);
      }
      raw[field] = String(precio);
    }
  }
  const ahora = fechaMinetur(now);
  let ultima = null;
  for (const raw of porId.values()) {
    const f = raw._fecha;
    delete raw._fecha;
    if (f && orden(f) <= orden(ahora) && (!ultima || orden(f) > orden(ultima))) ultima = f;
  }
  const parsed = parseResponse({ Fecha: ultima ?? ahora, ResultadoConsulta: 'OK', ListaEESSPrecio: [...porId.values()] });
  parsed.stations = parsed.stations.filter((st) => Object.keys(st.prices).length);
  return buildCopia({ ...parsed }, now, opts, true);
}

const pausa = (ms) => new Promise((r) => setTimeout(r, ms));
// Un 4xx (403 de protección, 429 de límite…) no se reintenta ni se rodea; lo demás (503, cortes, tiempo agotado) sí.
const sePuedeReintentar = (err) => !(err instanceof FetchError) || err.status == null || err.status >= 500;

/** Solo lo que se usa de cada gasolinera: así la respuesta grande se puede soltar y lo guardado ocupa poco. */
const CAMPOS = ['id', 'rotulo', 'direccion', 'codPostal', 'provincia', 'municipio', 'localidad', 'fechaPvp', 'horaPvp', 'tipoVenta', 'margen', 'horario', 'coordenadaX_dec', 'coordenadaY_dec'];
const compacta = (lista) => lista.map((it) => ({ precio: it?.precio, estacion: Object.fromEntries(CAMPOS.map((c) => [c, it?.estacion?.[c]])) }));

/** Función que el almacén llama para leer los precios del Geoportal. */
export function createGeoportalLoader({
  url = DEFAULT_GEOPORTAL_URL, timeoutMs = 90000, attempts = 10, retryDelayMs = 3000, minStations, fuels = GEOPORTAL_FUELS,
  keepMs = 15 * 60 * 1000, now = () => new Date(), sleep = pausa, logger = {},
} = {}) {
  // Carburantes ya descargados, por si la vuelta siguiente falla a medias: así cada vuelta avanza en vez de repetir.
  const guardados = new Map(); // clave -> { at, lista }
  async function pedir(fuel) {
    let ultimo;
    for (let i = 1; i <= attempts; i++) {
      try {
        const json = await fetchJson(`${url}/busquedaEstaciones`, { timeoutMs, headers: { 'User-Agent': USER_AGENT, Connection: 'close' }, body: searchBody(fuel.id) });
        if (!Array.isArray(json?.estaciones)) throw new FetchError('Formato inesperado del Geoportal: faltan las gasolineras');
        return compacta(json.estaciones);
      } catch (err) {
        ultimo = err;
        if (!sePuedeReintentar(err) || i === attempts) break;
        await sleep(retryDelayMs);
      }
    }
    throw ultimo;
  }

  return async () => {
    const datos = {};
    const fallos = [];
    const traer = async (fuel) => {
      const g = guardados.get(fuel.key);
      if (g && now().getTime() - g.at <= keepMs) { datos[fuel.key] = g.lista; return; }
      try {
        datos[fuel.key] = await pedir(fuel);
        guardados.set(fuel.key, { at: now().getTime(), lista: datos[fuel.key] });
      } catch (err) {
        // Sin gasóleo A o gasolina 95 no hay copia que valga; un carburante raro que falla se deja para la próxima.
        if (fuel.core) throw new Error(`Geoportal: ${err.message} (${fuel.key})`);
        fallos.push(`${fuel.key}: ${err.message}`);
      }
    };
    // Primero los imprescindibles (si fallan, no se gasta más), luego el resto de tres en tres: sin ráfagas.
    await mapLimit(fuels.filter((f) => f.core), 2, traer);
    await mapLimit(fuels.filter((f) => !f.core), 3, traer);
    if (fallos.length) logger.warn?.(`Geoportal: sin ${fallos.length} carburante(s) esta vez (${fallos.join('; ')})`);
    const copia = { ...convertGeoportal(datos, now(), { minStations }), via: 'geoportal' };
    guardados.clear(); // copia completa: la próxima vez se pide todo de nuevo (precios frescos)
    return copia;
  };
}
