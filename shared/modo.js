// Dos modos: «Mejor precio» (el carburante lo pagas tú: manda lo que te cuesta
// con los tréboles descontados) y «Más tréboles» (lo paga otro, por ejemplo la
// empresa, y los tréboles van a tu carnet). Por dentro siguen llamándose
// 'personal' y 'company' para no perder los ajustes guardados.
// Cada modo recuerda su vehículo y su orden de la lista.

import { selectVehicle } from './vehiculos.js';

export const MODES = {
  personal: { icon: '💶', label: 'Mejor precio', long: 'Mejor precio', hint: 'pagas tú, manda lo que te cuesta con los tréboles' },
  company: { icon: '🍀', label: 'Más tréboles', long: 'Más tréboles', hint: 'el carburante lo paga otro (la empresa) y los tréboles son tuyos' },
};

export const isCompany = (s) => s?.mode === 'company';

/** Quién paga un repostaje del registro (los antiguos, tú). */
export const payerOf = (entry) => (entry?.payer === 'company' ? 'company' : 'personal');

/** Clave de ajustes con el orden de la lista en el modo actual. */
export const sortKey = (s) => (isCompany(s) ? 'companySort' : 'sort');

/** Órdenes de la ruta en cada modo, y la clave de ajustes donde se guarda. */
const ROUTE_SORTS = {
  personal: { total: 'Mejor para ti', effective: 'Con tréboles', along: 'Orden en la ruta' },
  company: { treboles: 'Más tréboles', along: 'Orden en la ruta' },
};
export const routeSorts = (s) => ROUTE_SORTS[isCompany(s) ? 'company' : 'personal'];
export const routeSortKey = (s) => (isCompany(s) ? 'companyRouteSort' : 'routeSort');

/** Cambia de modo y pasa al vehículo que usaste la última vez en ese modo. */
export function switchMode(s, mode) {
  if (!MODES[mode]) return s;
  s.vehicleByMode = { ...(s.vehicleByMode ?? {}), [s.mode ?? 'personal']: s.vehicleId };
  s.mode = mode;
  const remembered = s.vehicleByMode[mode];
  // Si el vehículo recordado ya no existe, se queda el actual.
  if (remembered && remembered !== s.vehicleId && s.vehicles?.some((v) => v.id === remembered)) selectVehicle(s, remembered);
  return s;
}

/** Importe del registro separado por quién pagó. Los tréboles son siempre tuyos. */
export function splitByPayer(entries) {
  const out = { personal: 0, company: 0 };
  for (const e of entries) out[payerOf(e)] += Number(e.amount) || 0;
  return out;
}
