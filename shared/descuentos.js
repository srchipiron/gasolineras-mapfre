// Descuentos por marca que pone el usuario en Ajustes (p. ej. «Alcampo −3 céntimos» con la tarjeta del Club).
// Se guardan como [{ marca: 'Alcampo', cts: 3 }]. Una marca vale para todas sus gasolineras: «ALCAMPO»,
// «ALCAMPO VIGO», «E.S. ALCAMPO SANT BOI»… (la marca tiene que salir como palabra entera en el rótulo).
import { normalizeBrand } from './treboles.js';

/** Como mucho, 50 céntimos por litro: lo que pase de ahí es un error al escribir. */
export const MAX_CTS = 50;

/** La lista limpia: marcas con nombre y céntimos entre 0 y MAX_CTS (sin repetir marca). */
export function limpiarDescuentos(lista) {
  const out = new Map();
  for (const d of Array.isArray(lista) ? lista : []) {
    const marca = String(d?.marca ?? '').trim().slice(0, 40);
    const cts = Number(String(d?.cts ?? '').replace(',', '.'));
    const clave = normalizeBrand(marca);
    if (!clave || !(cts > 0)) continue;
    out.set(clave, { marca, cts: Math.min(MAX_CTS, Math.round(cts * 10) / 10) });
  }
  return [...out.values()];
}

/** Descuento en €/L para el rótulo de una gasolinera (0 si no hay). Si casan varias, el mayor. */
export function descuentoDe(rotulo, lista) {
  if (!Array.isArray(lista) || !lista.length) return 0;
  const r = ` ${normalizeBrand(rotulo)} `;
  let mejor = 0;
  for (const d of lista) {
    const clave = normalizeBrand(d?.marca);
    const cts = Number(d?.cts);
    if (clave && cts > 0 && r.includes(` ${clave} `)) mejor = Math.max(mejor, Math.min(cts, MAX_CTS));
  }
  return mejor / 100;
}

/**
 * Cómo queda tu descuento en la ficha de una gasolinera. No se suma a los tréboles:
 * vale el que más ahorra (la misma regla que el orden de la lista, ver ranking.js).
 * `conTreboles` es el €/L con tréboles, o null si aquí no dan. null si no hay descuento.
 */
export function compararDescuento({ price, dto, conTreboles = null }) {
  if (!(dto > 0) || !(price > dto)) return null;
  const con = price - dto;
  return { con, usa: conTreboles == null || con < conTreboles };
}
