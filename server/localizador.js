// Descarga automática de la lista de gasolineras adheridas desde el localizador
// oficial de Club MAPFRE (mapfretecuidamos.com/gasolineras), con permiso de
// MAPFRE (Javi, 14/12/2026). La usa scripts/descargar-adheridas.mjs una vez al
// día desde GitHub Actions (.github/workflows/adheridas.yml).
//
// El localizador pide usuario y contraseña (HTTP Basic). No se guardan en el
// repositorio (es público): se leen de los secretos MAPFRE_USUARIO y
// MAPFRE_CLAVE o, si no los hay, del código de la propia página del mapa, que
// es de donde los toma el navegador.

export const PAGINA = 'https://www.mapfretecuidamos.com/gasolineras/';
export const SERVICIO = 'https://www.mapfretecuidamos.com/serviciostecuidamos/collaborating-center';
const UA = 'Mozilla/5.0 (Repostar con Treboles; descarga diaria autorizada)';

/** Usuario y contraseña del localizador escritos en el código JS de la página. */
export function credencialesEnCodigo(js) {
  const usuario = js.match(/\busername\s*=\s*["']([^"']+)["']/)?.[1];
  const clave = js.match(/\bpassword\s*=\s*["']([^"']+)["']/)?.[1];
  return usuario && clave ? { usuario, clave } : null;
}

/** Scripts propios de la página (los de otros dominios no llevan el localizador). */
export function scriptsPropios(html, base = PAGINA) {
  const out = [];
  for (const m of html.matchAll(/<script[^>]*\bsrc=["']([^"']+)["']/gi)) {
    const url = new URL(m[1].replace(/&amp;/g, '&'), base);
    if (url.hostname === new URL(base).hostname) out.push(url.href);
  }
  return out;
}

async function texto(fetchFn, url, init = {}) {
  const r = await fetchFn(url, { ...init, headers: { 'user-agent': UA, ...(init.headers ?? {}) }, signal: AbortSignal.timeout(60000) });
  if (!r.ok) throw new Error(`${url} respondió ${r.status}`);
  return r.text();
}

/** Busca las credenciales en los scripts de la página del mapa. */
export async function credencialesDeLaPagina({ fetchFn = fetch } = {}) {
  const html = await texto(fetchFn, PAGINA);
  for (const url of scriptsPropios(html)) {
    const c = credencialesEnCodigo(await texto(fetchFn, url));
    if (c) return c;
  }
  throw new Error('No encuentro el usuario y la contraseña del localizador en la página del mapa (¿ha cambiado la web?)');
}

/**
 * Una búsqueda en el localizador. Devuelve la respuesta tal cual
 * ({ message: { contenido: [...] } }): trae todas las adheridas de España.
 */
export async function descargarLocalizador({ usuario, clave, fetchFn = fetch, lat = 40.4168, lon = -3.7038 }) {
  const cuerpo = await texto(fetchFn, SERVICIO, {
    method: 'POST',
    headers: {
      'content-type': 'application/json;charset=utf-8',
      accept: 'application/json',
      authorization: `Basic ${Buffer.from(`${usuario}:${clave}`).toString('base64')}`,
    },
    body: JSON.stringify({ latitude: lat, longitude: lon, collaboratorType: '3,4' }),
  });
  const data = JSON.parse(cuerpo);
  if (!Array.isArray(data?.message?.contenido)) throw new Error('El localizador no ha devuelto una lista de gasolineras');
  return data;
}

export const MINIMO_ESTACIONES = 1000; // la lista de toda España ronda las 3.300
export const CAIDA_MAXIMA = 0.2; // si de un día para otro desaparece más del 20 %, algo raro pasa

/**
 * ¿Se puede publicar la lista nueva? Protege de una respuesta a medias del
 * localizador: sin esto, las que faltasen dejarían de dar tréboles en la app.
 * @returns {string|null} el motivo para no publicarla, o null si está bien
 */
export function motivoParaNoPublicar(nuevas, anteriores = 0) {
  if (nuevas < MINIMO_ESTACIONES) return `solo ${nuevas} gasolineras (mínimo ${MINIMO_ESTACIONES})`;
  if (anteriores && nuevas < anteriores * (1 - CAIDA_MAXIMA)) {
    return `${nuevas} gasolineras frente a ${anteriores} de la lista anterior (más de un ${CAIDA_MAXIMA * 100} % menos)`;
  }
  return null;
}
