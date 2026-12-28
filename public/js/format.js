// Formato de números y textos (es-ES) y escapado de HTML.

import { brandStyle } from '../../shared/marcas.js'; // relativa: este fichero también se carga en los tests

const nf = (d) => new Intl.NumberFormat('es-ES', { minimumFractionDigits: d, maximumFractionDigits: d });
const NF3 = nf(3), NF2 = nf(2), NF1 = nf(1), NF0 = nf(0);

export const eurL = (n) => (n == null ? '—' : `${NF3.format(n)} €`);
export const eur = (n) => (n == null ? '—' : `${NF2.format(n)} €`);
export const eur0 = (n) => (n == null ? '—' : `${NF0.format(n)} €`);
export const num2 = (n) => (n == null ? '—' : NF2.format(n));
export const num3 = (n) => (n == null ? '—' : NF3.format(n));
export const pct = (n) => `${NF0.format(n)} %`;

/** Variación de precio en céntimos: «▼ 1,2 cts», «▲ 0,5 cts» o «= ». */
export function cents(delta) {
  if (delta == null) return '';
  const c = Math.round(delta * 1000) / 10;
  if (c === 0) return '= ayer';
  return `${c < 0 ? '▼' : '▲'} ${NF1.format(Math.abs(c))} cts`;
}

/** Minutos de camino en llano: «3 min», «1 h 05». Vacío si no se sabe. */
export function minutos(n) {
  if (!Number.isFinite(n) || n < 0) return '';
  const m = Math.max(1, Math.round(n));
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`;
}

export function km(n) {
  if (n == null) return '';
  if (n < 1) return `${NF0.format(Math.round(n * 1000 / 10) * 10)} m`;
  return `${n < 10 ? NF1.format(n) : NF0.format(n)} km`;
}

export function duration(min) {
  const h = Math.floor(min / 60), m = Math.round(min % 60);
  return h ? `${h} h ${m} min` : `${m} min`;
}

/**
 * Fecha del Ministerio («19/11/2026 18:33:27», hora de Madrid) -> Date.
 * Antes de las 10 escribe la hora con una sola cifra: «20/11/2026 6:39:42».
 */
export function parseFecha(fecha) {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})(?:\s+(\d{1,2}):(\d{2}))?/.exec(fecha ?? '');
  return m ? new Date(+m[3], m[2] - 1, +m[1], +(m[4] ?? 0), +(m[5] ?? 0)) : null;
}

// Un solo formateador: crear uno en cada llamada (toLocaleDateString) es de lo más
// lento que hace la app en un móvil modesto.
const FECHA = new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short', year: 'numeric' });
const HORA = new Intl.DateTimeFormat('es-ES', { hour: '2-digit', minute: '2-digit' });
const valida = (d) => d instanceof Date && !Number.isNaN(d.getTime());

export function date(iso) {
  if (!iso) return '';
  const d = new Date(iso.length === 10 ? `${iso}T12:00:00` : iso);
  return valida(d) ? FECHA.format(d) : '';
}

/** «08:36». Vacío si la fecha no vale. */
export const hora = (d) => (valida(d) ? HORA.format(d) : '');

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ESC[c]);

/** Plantilla HTML que escapa automáticamente los valores interpolados. */
export function html(strings, ...values) {
  let out = strings[0];
  values.forEach((v, i) => {
    out += (v instanceof Raw ? v.value : Array.isArray(v) ? v.map((x) => (x instanceof Raw ? x.value : esc(x))).join('') : esc(v)) + strings[i + 1];
  });
  return new Raw(out);
}
class Raw {
  constructor(value) { this.value = value; }
  toString() { return this.value; }
}
export const raw = (s) => new Raw(s);

export function todayISO(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/**
 * De dónde vienen los precios que se ven, según /api/status. `stale` = el Ministerio no responde ahora.
 * Devuelve { stale, fuente, corta, origen }: `fuente` en palabras llanas y completa, `corta` para el aviso y `origen` para
 * la línea «Origen» de debajo de la hora de los precios.
 */
export function fuentePrecios(st) {
  if (!st) return { stale: false, fuente: '', corta: '', origen: '' };
  if (st.demo) return { stale: false, fuente: 'datos inventados de demostración', corta: 'demostración', origen: 'demostración (inventados)' };
  if (!st.stale) return { stale: false, fuente: 'Ministerio para la Transición Ecológica (oficial)', corta: 'Ministerio', origen: 'Ministerio (oficial, en directo)' };
  const mapa = 'web del mapa del Ministerio';
  const por = {
    geoportal: ['Geoportal de Gasolineras del Ministerio (su web oficial)', 'Geoportal', mapa],
    excel: ['Excel del Geoportal de Gasolineras del Ministerio', 'Excel del Geoportal', `Excel de la ${mapa}`],
    gps: ['ficheros GPS del Ministerio (se actualizan una vez al día)', 'ficheros GPS, diarios', 'ficheros diarios del Ministerio'],
  };
  if (por[st.backupVia]) { const [fuente, corta, origen] = por[st.backupVia]; return { stale: true, fuente, corta, origen }; }
  if (st.backupVia === 'github') {
    const de = { geoportal: 'bajada del Geoportal de Gasolineras', excel: 'del Excel del Geoportal', gps: 'de los ficheros GPS del Ministerio (diarios)' }[st.backupOrigin];
    const origen = `${{ geoportal: mapa, excel: `Excel de la ${mapa}`, gps: 'ficheros diarios del Ministerio' }[st.backupOrigin] ?? 'Ministerio'} (copia guardada)`;
    return { stale: true, fuente: de ? `copia guardada en GitHub, ${de}` : 'última copia buena del Ministerio, guardada en GitHub', corta: 'copia guardada', origen };
  }
  return { stale: true, fuente: 'última descarga buena del Ministerio, guardada en el servidor', corta: 'última descarga', origen: 'última descarga del Ministerio' };
}

/** Minutos que pueden tener los precios de una fuente de reserva sin que haga falta avisar (el Ministerio los renueva cada media hora). */
export const AVISO_DESDE_MIN = 90;

/**
 * Aviso de arriba cuando el Ministerio no responde: dos líneas cortas (para no empujar el mapa y la lista fuera de la
 * pantalla). `hhmm` es la hora de los precios ya formateada (o null si no se sabe) y `minutos`, su antigüedad.
 * Devuelve null (sin aviso) si los precios son de ahora aunque vengan de una reserva oficial: lo que importa al que va a
 * repostar es que estén al día, no por qué puerta del Ministerio han llegado. Los ficheros GPS (diarios) siempre avisan.
 */
export function avisoMinisterio(st, hhmm, minutos = null) {
  const { fuente, corta } = fuentePrecios(st);
  const diario = st?.backupVia === 'gps' || st?.backupOrigin === 'gps';
  if (!diario && Number.isFinite(minutos) && minutos <= AVISO_DESDE_MIN) return null;
  return {
    titulo: '⚠️ Precios sin actualizar',
    detalle: hhmm ? `Precios de las ${hhmm} · ${corta}` : `Pueden no ser de ahora · ${corta}`,
    ayuda: `El Ministerio no responde y los precios pueden haber cambiado desde entonces. Fuente: ${fuente}`, // al pulsar o pasar el ratón
  };
}

/**
 * Nombre de una gasolinera para una frase. Si la otra con la que se compara es
 * de la misma marca, se añade la calle para distinguirlas: «Repsol (Calle Mayor, 3)».
 */
export function nombreFrase(st, otra = null) {
  if (!st) return '';
  const misma = otra && otra.id !== st.id && String(otra.brand ?? '').trim().toUpperCase() === String(st.brand ?? '').trim().toUpperCase();
  if (!misma || !st.address) return st.brand;
  const calle = st.address.length > 40 ? `${st.address.slice(0, 39).trimEnd()}…` : st.address;
  return `${st.brand} (${calle})`;
}

/**
 * Por qué no ganas tréboles en una gasolinera de la lista ('' si sí los ganas).
 * Para que no pase desapercibido cuando la aconsejada es, por ejemplo, un Alcampo.
 */
export function sinTreboles(r) {
  if (!r || r.treboles > 0) return '';
  return r.mapfre
    ? 'hoy ya has llegado al tope de 100 € al día o 300 € a la semana (o este carburante no da tréboles)'
    : 'no es de Club MAPFRE';
}

/**
 * Franja «Te aconsejo» de arriba (solo móvil): la mejor gasolinera con su precio y distancia, para verla sin bajar
 * por el formulario y el mapa. Es un botón con `data-open` (abre su ficha). Vacío si no hay recomendación.
 */
/** Con «gasolina», cuál es la que sale más barata en la gasolinera aconsejada. */
const GRADO = { g95e5: 'Gasolina 95', g98e5: 'Gasolina 98' };

export function mejorOpcionHtml(rec) {
  if (!rec?.best) return '';
  const b = rec.best;
  const st = b.station;
  const precio = eurL(b.price);
  const { tile } = brandStyle(st.brand);
  // Dos líneas: arriba «Te aconsejo · km · min», abajo la marca en grande; el precio a la derecha.
  return html`<button type="button" class="best-strip-btn" data-open="${st.id}">
    ${tile ? html`<img class="strip-logo" src="${tile}" alt="" decoding="async">` : ''}
    <span class="txt">
      <span class="lbl">${rec.company ? '🍀' : '💶'} Te aconsejo · <span class="km">${km(st.distanceKm ?? 0)}${Number.isFinite(b.etaMin) ? html` · ${minutos(b.etaMin)}` : ''}</span></span>
      <strong>${b.mapfre ? '🍀 ' : ''}${st.brand}${sinTreboles(b) ? html` <span class="sin-treb">sin tréboles</span>` : ''}</strong>
    </span>
    <span class="pr">${precio}${GRADO[b.fuelKey] ? html`<span class="grado-pr">${GRADO[b.fuelKey]}</span>` : ''}</span>
  </button>`;
}
