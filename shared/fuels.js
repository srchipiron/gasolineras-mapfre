// Carburantes que publica el Ministerio (Geoportal de Hidrocarburos).
// `field` es el nombre exacto del campo en la API REST. Si el Ministerio añade
// campos "Precio ..." nuevos, se aceptan igualmente con una clave generada.

export const FUELS = [
  { key: 'gasoleoA', label: 'Diésel', short: 'Diésel', field: 'Precio Gasoleo A' },
  { key: 'g95e5', label: 'Gasolina 95', short: 'G95', field: 'Precio Gasolina 95 E5' },
  { key: 'g98e5', label: 'Gasolina 98', short: 'G98', field: 'Precio Gasolina 98 E5' },
  { key: 'gasoleoP', label: 'Diésel Premium', short: 'Diésel+', field: 'Precio Gasoleo Premium' },
  { key: 'g95e5p', label: 'Gasolina 95 Premium', short: 'G95+', field: 'Precio Gasolina 95 E5 Premium' },
  { key: 'g95e10', label: 'Gasolina 95 E10', short: 'G95 E10', field: 'Precio Gasolina 95 E10' },
  { key: 'g98e10', label: 'Gasolina 98 E10', short: 'G98 E10', field: 'Precio Gasolina 98 E10' },
  { key: 'glp', label: 'GLP / Autogás', short: 'GLP', field: 'Precio Gases licuados del petróleo' },
  { key: 'gnc', label: 'Gas natural comprimido (GNC)', short: 'GNC', field: 'Precio Gas Natural Comprimido' },
  { key: 'gnl', label: 'Gas natural licuado (GNL)', short: 'GNL', field: 'Precio Gas Natural Licuado' },
  { key: 'gasoleoB', label: 'Gasóleo B (agrícola)', short: 'Gasóleo B', field: 'Precio Gasoleo B' },
  { key: 'biodiesel', label: 'Biodiésel', short: 'Biodiésel', field: 'Precio Biodiesel' },
  { key: 'bioetanol', label: 'Bioetanol', short: 'Bioetanol', field: 'Precio Bioetanol' },
  { key: 'dieselRenovable', label: 'Diésel renovable', short: 'Diésel R', field: 'Precio Diésel Renovable' },
  { key: 'gasolinaRenovable', label: 'Gasolina renovable', short: 'Gasolina R', field: 'Precio Gasolina Renovable' },
  { key: 'gasolina95E25', label: 'Gasolina 95 E25', short: 'E25', field: 'Precio Gasolina 95 E25' },
  { key: 'gasolina95E85', label: 'Gasolina 95 E85', short: 'E85', field: 'Precio Gasolina 95 E85' },
  { key: 'biogasNaturalComprimido', label: 'Biogás comprimido', short: 'BioGNC', field: 'Precio Biogas Natural Comprimido' },
  { key: 'biogasNaturalLicuado', label: 'Biogás licuado', short: 'BioGNL', field: 'Precio Biogas Natural Licuado' },
  { key: 'adblue', label: 'AdBlue', short: 'AdBlue', field: 'Precio Adblue' },
  { key: 'hidrogeno', label: 'Hidrógeno (€/kg)', short: 'H₂', field: 'Precio Hidrogeno' },
];

/**
 * «Gasolina» (Javi, 22/12): no es un carburante del Ministerio, sino la gasolina 95 o la 98, la que esté más barata
 * en cada gasolinera. Así no se pierde ninguna que solo tenga una de las dos. A igual precio, la 98.
 */
export const GASOLINA = 'gasolina';
export const GRADOS_GASOLINA = ['g95e5', 'g98e5'];
export const FUEL_GASOLINA = { key: GASOLINA, label: 'Gasolina', short: 'Gasolina', virtual: true };

/** Clave del precio que cuenta en una gasolinera: la del carburante o, con «gasolina», la de la 95 o la 98 más barata. */
export function claveDePrecio(prices, fuel) {
  if (fuel !== GASOLINA) return prices?.[fuel] != null ? fuel : null;
  let mejor = null;
  for (const k of GRADOS_GASOLINA) if (prices?.[k] != null && (mejor == null || prices[k] <= prices[mejor])) mejor = k;
  return mejor;
}

/** Precio que cuenta (ver claveDePrecio) o undefined si no lo vende. */
export function precioDe(prices, fuel) {
  const k = claveDePrecio(prices, fuel);
  return k ? prices[k] : undefined;
}

/** «95» o «98» si el carburante es «gasolina»; '' si no. */
export function gradoDe(prices, fuel) {
  if (fuel !== GASOLINA) return '';
  return ({ g95e5: '95', g98e5: '98' })[claveDePrecio(prices, fuel)] ?? '';
}

/** Los que se eligen en la app (Javi, 22/12): diésel y gasolina. El resto solo sale si ya lo tenías puesto. */
export const PRINCIPALES = ['gasoleoA', GASOLINA];

/** Equivalencias para pasar a los principales un carburante parecido (la 98 E10 es gasolina, el diésel premium, diésel…). */
export const A_PRINCIPAL = {
  g95e5: GASOLINA, g98e5: GASOLINA, g95e10: GASOLINA, g98e10: GASOLINA, g95e5p: GASOLINA, gasolina95E25: GASOLINA, gasolinaRenovable: GASOLINA,
  gasoleoP: 'gasoleoA', gasoleoB: 'gasoleoA', biodiesel: 'gasoleoA', dieselRenovable: 'gasoleoA',
};

/** Carburantes del desplegable: diésel y gasolina y, si usas otro (p. ej. GLP), también ese. */
export function carburantesParaElegir(actual = null) {
  const extra = actual && !PRINCIPALES.includes(actual) ? FUELS.filter((f) => f.key === actual) : [];
  return [FUEL_BY_KEY.gasoleoA, FUEL_GASOLINA, ...extra];
}

/** Al apuntar un repostaje se dice cuál echaste de verdad: diésel, 95 o 98 (y el que fuera, si es otro). */
export function carburantesParaApuntar(actual = null) {
  const keys = ['gasoleoA', ...GRADOS_GASOLINA];
  return FUELS.filter((f) => keys.includes(f.key) || f.key === actual);
}

export const FUEL_BY_KEY = Object.fromEntries([...FUELS, FUEL_GASOLINA].map((f) => [f.key, f]));
const FUEL_BY_FIELD = Object.fromEntries(FUELS.map((f) => [normField(f.field), f]));

function normField(s) {
  return String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
}

/** Clave interna para un campo "Precio XXX" de la API (o null si no es un precio). */
export function fuelKeyForField(field) {
  const n = normField(field);
  if (!n.startsWith('precio ')) return null;
  const known = FUEL_BY_FIELD[n];
  if (known) return known.key;
  return n
    .slice('precio '.length)
    .replace(/[^a-z0-9]+(.)?/g, (_, c) => (c ? c.toUpperCase() : ''));
}

export function fuelLabel(key) {
  return FUEL_BY_KEY[key]?.label ?? key;
}
