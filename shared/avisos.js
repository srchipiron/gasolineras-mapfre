// Configuración de los avisos de precio con la app cerrada (la lee el service
// worker: public/js/avisos-fondo.js). Por cada favorita con precio objetivo:
// dónde está y el % de tréboles de los próximos días según las reglas de
// treboles.js (nada inventado: si cambia el día 1, ya va calculado).

import { percentFor, fuelEligible } from './treboles.js';

export const DIAS_AVISOS = 21;

const diaISO = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/**
 * @param favorites [{ id, brand, address, locality, target }]
 * @param byId Map id → resultado de enrich() (con station y rule)
 */
export function configAvisos({ favorites = [], byId = new Map(), settings = {}, activo = false, hoy = new Date() }) {
  const program = settings.program;
  const fuel = settings.fuel;
  const cuenta = fuelEligible(program, fuel);
  const favs = [];
  for (const f of favorites) {
    const r = byId.get(f.id);
    if (!r?.station || f.target == null) continue;
    const pcts = {};
    let pctNormal = 0;
    for (let i = 0; i < DIAS_AVISOS; i++) {
      const d = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() + i, 12);
      const p = cuenta ? percentFor(r.rule, d) : 0;
      pcts[diaISO(d)] = p;
      if (d.getDate() > 5) pctNormal = p; // un día corriente, para cuando se acaben los calculados
    }
    favs.push({
      id: f.id, brand: f.brand, address: f.address, locality: f.locality, target: f.target,
      lat: r.station.lat, lon: r.station.lon, pcts, pctNormal,
    });
  }
  return { v: 1, activo, fuel, trebolValue: program?.trebolValue ?? 1, favs, hechoEl: hoy.toISOString() };
}
