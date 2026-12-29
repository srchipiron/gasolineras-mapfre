// Cálculo de resultados: precio efectivo con tréboles, coste real del
// repostaje (incluido el desvío), filtros, orden y estadísticas.

import { findRule, percentFor, treblesFor, fuelEligible, eligibleAmount, isApprox, normalizeBrand } from './treboles.js';
import { isOpenAt, parseSchedule } from './horario.js';
import { brandId } from './marcas.js';
import { claveDePrecio } from './fuels.js';
import { descuentoDe } from './descuentos.js';

// Los km por carretera suelen ser ~30 % más que en línea recta.
export const ROAD_FACTOR = 1.3;

// Velocidad media para calcular a qué hora llegarías a una gasolinera (mezcla de ciudad y carretera).
export const ARRIVAL_SPEED_KMH = 50;

export const SORTS = {
  total: 'Mejor para ti',
  effective: 'Con tréboles',
  price: 'Surtidor',
  distance: 'Distancia',
};

// Modo «Más tréboles»: el carburante lo paga un tercero y los tréboles son tuyos.
export const COMPANY_SORTS = {
  treboles: 'Más tréboles',
  price: 'Surtidor',
  distance: 'Distancia',
};

/**
 * Enriquece cada estación con los datos del carburante elegido.
 * @param {object[]} stations estaciones con `prices` y `distanceKm` (o `offRouteKm`)
 * @param {object} opts { fuel, program, overrides, official, litres, consumption, now, capLeft }
 *   capLeft: euros que aún dan tréboles hoy (tope de 100 €/día y 300 €/semana)
 */
export function enrich(stations, opts) {
  const {
    fuel, program, overrides = {}, official = null, litres = 40, consumption = 6.5, now = new Date(), capLeft = Infinity,
    descuentos = [],
  } = opts;
  const trebolValue = program?.trebolValue ?? 1;
  const eligibleFuel = fuelEligible(program, fuel);
  const out = [];
  for (const st of stations) {
    // Con «gasolina», la 95 o la 98, la más barata de esta gasolinera (`fuelKey` dice cuál).
    const fuelKey = claveDePrecio(st.prices, fuel);
    const price = fuelKey ? st.prices[fuelKey] : null;
    if (price == null) continue;
    const rule = findRule(st, program, overrides, official);
    // El GLP y el GNC no dan tréboles aunque la estación esté adherida.
    let pct = eligibleFuel ? percentFor(rule, now) : 0;
    // Tu descuento de esa marca (Ajustes), en €/L. Club MAPFRE no se acumula con otros descuentos de la estación:
    // si los dos valen, cuenta el que más te ahorra.
    const dto = descuentoDe(st.brand, descuentos);
    const conTreboles = (p) => {
      const a = litres * p;
      // Solo da tréboles la parte del importe que cabe en el tope. La Tarjeta Repsol Carburante no tiene el tope del carnet.
      const el = rule?.noCap ? a : Math.max(0, Math.min(eligibleAmount(a, program), capLeft));
      const sh = a > 0 ? el / a : 0;
      return { amount: a, eligible: el, share: sh, eff: p * (1 - (pct / 100) * trebolValue * sh) };
    };
    const usaDescuento = dto > 0 && dto < price && (!(pct > 0) || price - dto < conTreboles(price).eff);
    if (usaDescuento) pct = 0;
    // Lo que pagas en el surtidor por litro (con tu descuento, si lo usas).
    const pagado = usaDescuento ? price - dto : price;
    const { amount, eligible, share, eff } = conTreboles(pagado);
    const detourKm = (st.offRouteKm ?? st.distanceKm ?? 0) * 2 * ROAD_FACTOR;
    const detourCost = (detourKm * consumption / 100) * pagado;
    const fillCost = litres * eff;
    const week = parseSchedule(st.schedule);
    // A qué hora llegarías (km por carretera hasta ella, a velocidad media) y si seguirá abierta entonces.
    const etaMin = Math.round(((st.alongKm ?? 0) + (st.offRouteKm ?? st.distanceKm ?? 0) * ROAD_FACTOR) / ARRIVAL_SPEED_KMH * 60);
    // Variación frente a ayer (si el servidor conoce los precios de ayer).
    const prevPrice = st.prev?.[fuelKey];
    const change = prevPrice != null ? Math.round((price - prevPrice) * 1000) / 1000 : null;
    out.push({
      station: st,
      price,
      // Tu descuento de la marca (€/L) si se aplica, y el precio que pagas con él.
      descuento: usaDescuento ? dto : 0,
      pagado,
      fuelKey,
      rule,
      mapfre: !!rule && pct > 0,
      adherida: !!rule,
      tipo: rule?.source === 'manual' ? 'manual' : rule?.tipo ?? null,
      approx: isApprox(rule),
      percent: pct,
      effective: eff,
      treboles: rule ? treblesFor(eligible, pct) : 0,
      // % del repostaje que vuelve en tréboles, ya con el tope (para ordenar).
      trebolShare: pct * share,
      cappedBy: eligible < amount ? amount - eligible : 0,
      detourKm,
      detourCost,
      totalCost: fillCost + detourCost,
      // Lo que paga quien paga el surtidor (sin descontar tréboles): en el
      // modo «Más tréboles», el tercero.
      pumpCost: amount + detourCost,
      open: isOpenAt(week, now),
      etaMin,
      // null si no se sabe el horario; false si estará cerrada cuando llegues.
      openAtArrival: isOpenAt(week, new Date(now.getTime() + etaMin * 60000)),
      change,
    });
  }
  return out;
}

/** Tipos del mapa oficial, con los mismos nombres que su desplegable. */
export const OFFICIAL_FILTERS = {
  all: 'Todas las adheridas',
  colaboradora: 'Más EESS colaboradoras',
  repsol: 'Gasolinera Repsol',
};

export function filterResults(list, { onlyMapfre = false, openNow = false, hideRestricted = true, tipo = 'all', hiddenBrands = [] } = {}) {
  const hidden = new Set(hiddenBrands ?? []);
  return list.filter((r) => {
    if (hidden.size && hidden.has(brandId(r.station.brand))) return false;
    if (onlyMapfre && !r.mapfre) return false;
    // Como en el mapa oficial: «Más EESS colaboradoras» o «Gasolinera Repsol».
    // Las que marcas tú a mano se ven siempre.
    if (tipo !== 'all' && !inOfficialFilter(r, tipo)) return false;
    if (openNow && r.open === false) return false;
    if (hideRestricted && r.station.saleType === 'R') return false;
    return true;
  });
}

const dist = (r) => r.station.offRouteKm ?? r.station.distanceKm ?? 0;
const COMPARATORS = {
  effective: (a, b) => a.effective - b.effective || a.price - b.price || dist(a) - dist(b),
  price: (a, b) => a.price - b.price || dist(a) - dist(b),
  total: (a, b) => a.totalCost - b.totalCost || dist(a) - dist(b),
  distance: (a, b) => dist(a) - dist(b) || a.effective - b.effective,
  along: (a, b) => (a.station.alongKm ?? 0) - (b.station.alongKm ?? 0),
  // Modo «Más tréboles»: primero las que más % te devuelven en tréboles; entre
  // iguales, la que menos le cuesta al tercero (surtidor y desvío).
  treboles: (a, b) => (b.trebolShare ?? 0) - (a.trebolShare ?? 0) || a.pumpCost - b.pumpCost || dist(a) - dist(b),
};

export function sortResults(list, sort = 'effective') {
  return list.slice().sort(COMPARATORS[sort] ?? COMPARATORS.effective);
}

/**
 * Las que estarán cerradas cuando llegues («Cierra antes de llegar», o cerrada ahora y aún cerrada a tu paso) van al
 * final, sin cambiar el orden de las demás ni el suyo entre ellas. Pedido por Javi el 25/12/2026 para la lista de
 * Ruta: el plan ya se las saltaba, pero en la lista salían mezcladas.
 */
export function cerradasAlFinal(list) {
  const abiertas = [], cerradas = [];
  for (const r of list) (r.openAtArrival === false ? cerradas : abiertas).push(r);
  return [...abiertas, ...cerradas];
}

/**
 * La lista de «Cerca»: ordenada y, en el orden por defecto («Lo mejor para ti» y «Más tréboles»), con las que estarán
 * cerradas al llegar al final, como «Te aconsejo». Si eliges precio o distancia, se respeta tal cual.
 */
export function ordenarLista(list, sort) {
  const ordenada = sortResults(list, sort);
  return sort === 'total' || sort === 'treboles' ? cerradasAlFinal(ordenada) : ordenada;
}

function minBy(list, key) {
  let best = null;
  for (const r of list) if (!best || r[key] < best[key]) best = r;
  return best;
}

/**
 * Con qué gasolinera se calcula el «Gasto del viaje» cuando no hay una sola aconsejada (p. ej. si hay plan de
 * paradas): en «Mejor precio», la más barata con los tréboles descontados; en «Más tréboles», la mejor de Club MAPFRE.
 * Solo cuentan las que estarán abiertas al pasar, si hay alguna.
 */
export function paraElViaje(list, { company = false } = {}) {
  const abiertas = list.filter((r) => r.openAtArrival !== false);
  const pool = abiertas.length ? abiertas : list;
  return (company ? minBy(pool.filter((r) => r.mapfre), 'effective') : null) ?? minBy(pool, 'effective');
}

/** Estadísticas de la zona y mejores opciones. */
export function summarize(list) {
  if (!list.length) return { count: 0 };
  const prices = list.map((r) => r.price).sort((a, b) => a - b);
  const avg = prices.reduce((s, p) => s + p, 0) / prices.length;
  const mapfreList = list.filter((r) => r.mapfre);
  const changes = list.map((r) => r.change).filter((c) => c != null);
  const nonMapfre = list.filter((r) => !r.mapfre);
  return {
    count: list.length,
    mapfreCount: mapfreList.length,
    min: prices[0],
    max: prices[prices.length - 1],
    avg,
    median: prices[Math.floor(prices.length / 2)],
    p33: prices[Math.floor((prices.length - 1) / 3)],
    p66: prices[Math.floor(((prices.length - 1) * 2) / 3)],
    bestEffective: minBy(list, 'effective'),
    bestMapfre: minBy(mapfreList, 'effective'),
    bestNonMapfre: minBy(nonMapfre, 'price'),
    cheapestPump: minBy(list, 'price'),
    bestTotal: minBy(list, 'totalCost'),
    avgChange: changes.length ? changes.reduce((a, c) => a + c, 0) / changes.length : null,
    changedUp: changes.filter((c) => c > 0).length,
    changedDown: changes.filter((c) => c < 0).length,
  };
}

/** ¿La gasolinera entra en el filtro de tipo del mapa oficial? */
export function inOfficialFilter(r, tipo = 'all') {
  return r.mapfre && (tipo === 'all' || r.tipo === tipo || r.tipo === 'manual');
}

/**
 * ¿Merecen la pena los tréboles? Compara la mejor gasolinera del filtro
 * (adheridas del tipo elegido) con la mejor de fuera del filtro, por coste
 * real: lo que pagas por tus litros ya descontados los tréboles, más el
 * combustible del desvío de ida y vuelta. Así cuentan el precio y la distancia.
 * `list` debe incluir todas las gasolineras, no solo las del filtro.
 */
export function compareFilter(list, { tipo = 'all' } = {}) {
  const inside = list.filter((r) => inOfficialFilter(r, tipo));
  const outside = list.filter((r) => !inOfficialFilter(r, tipo));
  const [bestIn, closedIn] = bestOpen(inside, (l) => minBy(l, 'totalCost'));
  const [bestOut, closedOut] = bestOpen(outside, (l) => minBy(l, 'totalCost'));
  return {
    bestIn,
    bestOut,
    // La mejor de cada lado, si está cerrada ahora (se avisa en la tarjeta de la abierta que se aconseja en su lugar).
    closedIn,
    closedOut,
    saving: bestIn && bestOut ? bestOut.totalCost - bestIn.totalCost : null,
    insideCount: inside.length,
    outsideCount: outside.length,
  };
}

/**
 * La mejor de una lista entre las que están abiertas ahora (o de horario desconocido). Si la mejor de todas está
 * cerrada, la devuelve aparte para avisar. Si no hay ninguna abierta, la mejor de todas (con su «cerrada ahora»).
 * @returns {[object|null, object|null]} [la que se aconseja, la mejor cerrada o null]
 */
export function bestOpen(list, pick) {
  const best = pick(list) ?? null;
  if (!best || best.open !== false) return [best, null];
  const open = pick(list.filter((r) => r.open !== false)) ?? null;
  return open ? [open, best] : [best, null];
}

/**
 * Modo «Más tréboles»: el tercero paga el surtidor (sin descontar tréboles, que
 * son tuyos). La mejor para ti es la del filtro que más tréboles te da; se
 * compara con la que menos le costaría al tercero para ver la diferencia.
 * Como en compareFilter, se aconsejan las abiertas ahora.
 */
export function compareCompany(list, { tipo = 'all' } = {}) {
  const inside = list.filter((r) => inOfficialFilter(r, tipo) && r.treboles > 0)
    .sort(COMPARATORS.treboles);
  const [best, closedBest] = bestOpen(inside, (l) => l[0]);
  const [cheapest, closedCheapest] = bestOpen(list, (l) => minBy(l, 'pumpCost'));
  return {
    best,
    cheapest,
    closedBest,
    closedCheapest,
    // Lo que paga de más el tercero por ir a la tuya en vez de a la más barata.
    extraForCompany: best && cheapest ? best.pumpCost - cheapest.pumpCost : null,
    insideCount: inside.length,
  };
}

// Margen de seguridad de la autonomía: el consumo real varía (cuestas, tráfico,
// aire acondicionado) y no conviene llegar con el depósito vacío.
export const RANGE_MARGIN = 0.85;

/**
 * Autonomía con lo que queda en el depósito: km que puedes hacer con margen.
 * @param {number} litresLeft litros que te quedan
 * @param {number} consumption L/100 km del vehículo
 */
export function usableRangeKm(litresLeft, consumption) {
  if (!(litresLeft > 0) || !(consumption > 0)) return null;
  return (litresLeft / consumption) * 100 * RANGE_MARGIN;
}

/** Km hasta la gasolinera siguiendo la ruta: lo recorrido más el desvío de ida. */
export const kmToStation = (r) => (r.station.alongKm ?? 0) + (r.station.offRouteKm ?? 0) * ROAD_FACTOR;

/** Las gasolineras de la ruta a las que llegas con la autonomía que te queda. */
export function reachable(list, rangeKm) {
  if (rangeKm == null) return list;
  return list.filter((r) => kmToStation(r) <= rangeKm);
}

/** La misma gasolinera, pero sin contar sus tréboles (precio de surtidor). */
function sinTreboles(r) {
  return { ...r, treboles: 0, trebolShare: 0, percent: 0, mapfre: false, effective: r.price, totalCost: r.pumpCost };
}

/**
 * La gasolinera que te aconseja la app, según quién paga.
 * - Mi coche: la que menos te cuesta de verdad (tus litros con los tréboles
 *   descontados, el tope incluido, más el carburante de ir y volver).
 * - Modo «Más tréboles»: la que más tréboles te da; entre iguales, la que menos
 *   le cuesta al tercero (surtidor y desvío).
 * Solo cuenta las que no están cerradas. `list` debe traer todas las
 * gasolineras (no solo las del filtro «Solo Club MAPFRE»): se busca lo mejor.
 */
export function recommend(list, { company = false, tipo = 'all' } = {}) {
  // Con un tipo elegido («Más EESS colaboradoras» o «Gasolinera Repsol»), los
  // tréboles de las demás no cuentan (p. ej. el 6 % de Repsol exige su
  // tarjeta): se comparan como si no dieran tréboles.
  const counted = tipo === 'all' ? list : list.map((r) => (r.treboles > 0 && !inOfficialFilter(r, tipo) ? sinTreboles(r) : r));
  const openNow = counted.filter((r) => r.open !== false);
  if (!openNow.length) return null;
  // Solo se aconseja una que siga abierta cuando llegues (la de pueblo que cierra en diez minutos no vale si estás a
  // veinte). Si ninguna cumple, se vuelve a las abiertas ahora: mejor eso que no aconsejar nada.
  const open = openNow.filter((r) => r.openAtArrival !== false);
  const pool = open.length ? open : openNow;
  const sorted = sortResults(pool, company ? 'treboles' : 'total');
  const best = sorted[0];
  // La que habría ganado sin este filtro, si cierra antes de que llegues: se avisa en la tarjeta.
  const mejorSinFiltro = open.length && open.length < openNow.length ? sortResults(openNow, company ? 'treboles' : 'total')[0] : null;
  const cierraAntes = mejorSinFiltro && mejorSinFiltro.station.id !== best.station.id ? mejorSinFiltro : null;
  const next = sorted[1] ?? null;
  const nearest = sortResults(pool, 'distance')[0];
  const cheapestForCompany = minBy(pool, 'pumpCost');
  // Mi coche: los tréboles cuentan (ya descontados en el coste real), pero si
  // una sin tréboles sale más barata, gana ella. Se guarda la rival para explicarlo.
  const withTreboles = sortResults(pool.filter((r) => r.treboles > 0), 'total')[0] ?? null;
  const withoutTreboles = sortResults(pool.filter((r) => !(r.treboles > 0)), 'total')[0] ?? null;
  const rival = best.treboles > 0 ? withoutTreboles : withTreboles;
  // La del litro más barato, si no es la aconsejada (pierde por el desvío): se nombra para que no parezca que falta.
  const litroMin = minBy(pool, 'price');
  const litroMasBarato = !company && litroMin && litroMin.station.id !== best.station.id && litroMin.price < best.price - 0.0005
    ? litroMin : null;
  return {
    litroMasBarato,
    best,
    // La que habría ganado pero cierra antes de que llegues (o null).
    cierraAntes,
    // La mejor del otro lado (con tréboles si la aconsejada no los da, y al revés)
    // y lo que te ahorras con la aconsejada frente a ella.
    rival: company ? null : rival,
    savingVsRival: company || !rival ? null : rival.totalCost - best.totalCost,
    next,
    nearest,
    company,
    // Mi coche: lo que te ahorras frente a la más cercana y frente a la segunda.
    savingVsNearest: company ? null : nearest.totalCost - best.totalCost,
    savingVsNext: company || !next ? null : next.totalCost - best.totalCost,
    // Modo «Más tréboles»: lo que paga de más el tercero por ir a la tuya.
    cheapestForCompany,
    extraForCompany: company ? best.pumpCost - cheapestForCompany.pumpCost : null,
  };
}

/** Categoría de precio para colorear: 'cheap' | 'mid' | 'expensive'. */
export function priceLevel(price, summary) {
  if (!summary || !summary.count || price == null) return 'mid';
  if (price <= summary.p33) return 'cheap';
  if (price > summary.p66) return 'expensive';
  return 'mid';
}
