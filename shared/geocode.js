// Búsqueda de direcciones en España. Funciona en el navegador y en Node.
//
//  - Nominatim (OpenStreetMap): el buscador principal.
//  - Photon (komoot, también con datos de OpenStreetMap): la alternativa
//    cuando Nominatim limita las peticiones (429), algo habitual desde
//    servidores con IP compartida como Render gratuito.

export const NOMINATIM_URL = 'https://nominatim.openstreetmap.org';
export const PHOTON_URL = 'https://photon.komoot.io';

// España con Canarias, Ceuta y Melilla (oeste, sur, este, norte).
const SPAIN_BBOX = '-18.4,27.4,4.6,44.0';

export function nominatimUrl(q, base = NOMINATIM_URL) {
  return `${base}/search?format=jsonv2&countrycodes=es&limit=6&accept-language=es&q=${encodeURIComponent(q)}`;
}

export function photonUrl(q, base = PHOTON_URL) {
  return `${base}/api/?limit=8&bbox=${SPAIN_BBOX}&q=${encodeURIComponent(q)}`;
}

const valid = (r) => Number.isFinite(r.lat) && Number.isFinite(r.lon) && r.label;

export function parseNominatim(data) {
  // Nominatim devuelve a veces el mismo nombre dos veces (la ciudad y su
  // término municipal): se deja solo el primero.
  const seen = new Set();
  return (Array.isArray(data) ? data : [])
    .map((r) => ({ label: String(r.display_name ?? ''), lat: Number(r.lat), lon: Number(r.lon) }))
    .filter((r) => valid(r) && !seen.has(r.label) && seen.add(r.label));
}

export function parsePhoton(data) {
  const seen = new Set();
  const out = [];
  for (const f of data?.features ?? []) {
    const p = f?.properties ?? {};
    if (p.countrycode && p.countrycode !== 'ES') continue;
    const street = [p.street, p.housenumber].filter(Boolean).join(' ');
    const place = [p.postcode, p.city ?? p.town ?? p.village ?? p.county].filter(Boolean).join(' ');
    const parts = [];
    for (const x of [p.name, street, p.locality, place, p.state]) if (x && !parts.includes(x)) parts.push(x);
    const label = parts.join(', ');
    const [lon, lat] = f?.geometry?.coordinates ?? [];
    const r = { label, lat: Number(lat), lon: Number(lon) };
    if (!valid(r) || seen.has(label)) continue;
    seen.add(label);
    out.push(r);
    if (out.length >= 6) break;
  }
  return out;
}

/**
 * Búsqueda con respaldo: primero `directo` (desde el móvil, con su propia IP) y, si falla, no contesta o no encuentra
 * nada, `servidor` (que prueba Nominatim y, si no, Photon). Un «sin resultados» del primero no es definitivo: a veces
 * Nominatim limita las peticiones y devuelve una lista vacía.
 */
export async function buscarConRespaldo(q, { directo, servidor }) {
  try {
    const results = await directo(q);
    if (Array.isArray(results) && results.length) return { results };
  } catch {
    /* sin conexión directa o bloqueado: se pregunta al servidor */
  }
  return servidor(q);
}
