// Plantillas HTML de resultados, resumen y ficha de la gasolinera.

import { brandStyle, brandWord } from '/shared/marcas.js';
import { html, raw, eurL, eur, km, minutos, num2, pct, date, cents, sinTreboles, nombreFrase } from './format.js';
import { openStatus, closedNote } from '/shared/horario.js';
import { FUELS, FUEL_BY_KEY, fuelLabel, claveDePrecio, GRADOS_GASOLINA } from '/shared/fuels.js';
import {
  programExpired,
  findRule, percentFor, effectivePrice, treblesFor, fuelEligible, eligibleAmount, isApprox, DEFAULT_PROGRAM,
} from '/shared/treboles.js';
import { provinciaName } from '/shared/provincias.js';
import { descuentoDe, compararDescuento } from '/shared/descuentos.js';

// Cuadradito con el emblema y los colores de la marca.
export function brandTile(brand, cls = '', extra = '') {
  const b = brandStyle(brand);
  return html`<span class="brand-tile b-${b.key} ${cls} ${b.tile ? 'has-logo' : ''}" aria-hidden="true">${tileFace(b)}${raw(extra)}</span>`;
}

// Lo de dentro del cuadradito: el logotipo si cabe; si no, el emblema.
const tileFace = (b) => (b.tile
  ? html`<img src="${b.tile}" alt="" loading="lazy" decoding="async">`
  : html`<span class="mono">${b.mono}</span>`);


function openBadge(r) {
  // Abierta es lo normal: solo se avisa de lo que no lo es (cerrada, o que cierra antes de que llegues).
  // Manda la hora a la que llegas (en Ruta, la de paso según «Salgo a las…»): abierta entonces, sin aviso.
  if (r.openAtArrival === false) return html`<span class="badge off">${r.open === true ? 'Cierra antes de llegar' : 'Cerrada'}</span>`;
  if (r.openAtArrival === true) return '';
  if (r.open === false) return html`<span class="badge off">Cerrada</span>`;
  return '';
}

function mapfreBadge(r) {
  if (!r.adherida) return '';
  if (r.rule?.needsCard) return html`<span class="badge" title="El 6 % es solo pagando con la Tarjeta Repsol Carburante">💳 solo con Tarjeta Repsol</span>`;
  if (!r.mapfre) return html`<span class="badge" title="Este carburante no da tréboles">🍀 sin tréboles</span>`;
  return html`<span class="badge mapfre" title="${r.rule.name}">🍀 ${pct(r.percent)}</span>${
    r.approx ? html`<span class="badge approx" title="Solo por la marca: compruébalo en el mapa oficial">aprox.</span>` : ''}`;
}

function changeChip(delta) {
  if (delta == null) return '';
  const cls = delta < 0 ? 'down' : delta > 0 ? 'up' : 'same';
  return html`<span class="chg ${cls}" title="Variación del precio en surtidor desde ayer">${cents(delta)}</span>`;
}

function noteBadges(note) {
  if (!note) return '';
  return html`${note.verdict === 'ok' ? html`<span class="badge ok" title="Te dieron tréboles aquí">✓ tréboles</span>` : ''}${
    note.verdict === 'ko' ? html`<span class="badge off" title="No te dieron tréboles aquí">✗ sin tréboles</span>` : ''}${
    note.note ? html`<span class="note-icon" title="${note.note}">📝</span>` : ''}`;
}

/** Columna de precio en el modo «Más tréboles»: lo que importa son tus tréboles. */
export function companyPrice(r) {
  return r.treboles > 0
    ? html`<div class="gain">+${num2(r.treboles)} 🍀</div><div class="pump">surtidor ${eurL(r.price)}</div>`
    : html`<div class="gain none">0 🍀</div><div class="pump">surtidor ${eurL(r.price)}</div>`;
}

/** Columna de precio: siempre el del surtidor en grande; debajo, con tréboles si los da. */
export function pumpPrice(r) {
  return html`<div class="eff">${eurL(r.price)}</div>
      ${r.descuento > 0 ? html`<div class="pump tre" title="Con tu descuento de ${r.station.brand} (Ajustes)">💳 ${eurL(r.pagado)}</div>`
        : r.mapfre ? html`<div class="pump tre">🍀 ${eurL(r.effective)}</div>` : html`<div class="pump">sin tréboles</div>`}`;
}

export function resultItem(r, i, { litres, mode = 'nearby', favorite = false, markMode = false, note = null, company = false }) {
  const st = r.station;
  const bs = brandStyle(st.brand);
  let where = mode === 'route'
    ? `km ${Math.round(st.alongKm)} · desvío ${km(st.offRouteKm)}`
    : km(st.distanceKm);
  // Cada trozo («km 290», «desvío 1,1 km») en una pieza: si no cabe, pasa entero a la línea siguiente.
  where = where.split(' · ').map((t) => t.replace(/ /g, '\u00a0')).join(' · ');
  return html`
  <li class="result ${r.mapfre ? 'is-mapfre' : ''} ${r.approx ? 'is-approx' : ''}" data-id="${st.id}" tabindex="0">
    <div class="rank brand-tile b-${bs.key} ${bs.tile ? 'has-logo' : ''}" aria-label="Puesto ${i + 1}">${tileFace(bs)}<span class="rank-n">${i + 1}</span></div>
    <div class="info">
      <div class="title">
        <strong>${st.brand}</strong>
        ${mapfreBadge(r)}
        ${openBadge(r)}
        ${st.saleType === 'R' ? html`<span class="badge off">Venta restringida</span>` : ''}
        ${favorite ? html`<span class="star" aria-label="Favorita">★</span>` : ''}
        ${noteBadges(note)}
      </div>
      <div class="addr">${st.address} · ${st.locality}</div>
      <div class="meta">${GRADOS_GASOLINA.includes(r.fuelKey) ? html`<b class="grado">${FUEL_BY_KEY[r.fuelKey].short}</b> · ` : ''}${company
        ? html`${where} · ${litres} L: el tercero paga ${eur(r.pumpCost)}`
        : html`${where} · <span class="coste" title="${litres} L con el desvío incluido${r.detourCost > 0.005 ? ` (${eur(r.detourCost)})` : ''}">${litres} L: <b>${eur(r.totalCost)}</b></span>`}</div>
    </div>
    <div class="price">
      ${company ? companyPrice(r) : pumpPrice(r)}
      ${r.change ? changeChip(r.change) : ''}
      ${markMode ? html`<button type="button" class="btn small mark ${r.adherida ? 'on' : ''}" data-mark="${st.id}" aria-pressed="${r.adherida}">${r.adherida ? '✓ Adherida' : '＋ Adherida'}</button>` : ''}
    </div>
  </li>`;
}

/** Cómo se llaman las del filtro en los avisos de «no hay ninguna». */
const FILTER_NOUNS = {
  all: 'adherida a Club MAPFRE',
  colaboradora: '«Más EESS colaboradoras»',
  repsol: '«Gasolinera Repsol»',
};

const FILTER_TITLES = {
  all: ['Mejor Club MAPFRE', 'Mejor sin Club MAPFRE'],
  colaboradora: ['Mejor «Más EESS colaboradoras»', 'Mejor fuera del filtro'],
  repsol: ['Mejor «Gasolinera Repsol»', 'Mejor fuera del filtro'],
};

/** Estadísticas de la lista: cuántas, la más barata (con su nombre), media, máximo y cambio desde ayer. */
function statsHtml(s) {
  return html`<div class="stats">
      <span><b>${s.count}</b> en la lista</span>
      <span>Mín. <b>${eurL(s.min)}</b>${s.cheapestPump ? html` <button type="button" class="link" data-open="${s.cheapestPump.station.id}">${s.cheapestPump.station.brand}</button>` : ''}</span>
      <span>Media <b>${eurL(s.avg)}</b></span>
      <span>Máx. <b>${eurL(s.max)}</b></span>
      ${s.avgChange != null ? html`<span>Desde ayer ${changeChip(s.avgChange)} <span class="muted">(${s.changedDown} bajan, ${s.changedUp} suben)</span></span>` : ''}
    </div>`;
}

/** Bajo la tarjeta de una abierta: la que habría sido mejor, pero está cerrada ahora. */
export function closedAlt(r, what) {
  if (!r) return '';
  return html`<span class="small closed-alt">🔒 Mejor, pero cerrada ahora: ${r.station.brand} (${what}, ${km(r.station.offRouteKm ?? r.station.distanceKm)})</span>`;
}

export function summaryHtml(s, {
  litres, fuel, program, capLeft = Infinity, onlyMapfre = false, officialCount = 0, comparison = null, tipo = 'all', radiusKm = null, enRuta = false,
  company = false, companyCmp = null,
}) {
  if (!fuelEligible(program, fuel)) {
    return html`<p class="verdict bad">El ${fuelLabel(fuel)} no da tréboles en Club MAPFRE: la lista está ordenada por precio en surtidor.</p>
      ${s.count ? html`<div class="stats"><span><b>${s.count}</b> gasolineras</span><span>Mín. <b>${eurL(s.min)}</b></span><span>Media <b>${eurL(s.avg)}</b></span><span>Máx. <b>${eurL(s.max)}</b></span></div>` : ''}`;
  }
  if (!officialCount) {
    return html`<div class="empty">Todavía no hay gasolineras adheridas cargadas: la app solo cuenta las de la <b>lista oficial del mapa de Club MAPFRE</b>.<br>
      <button type="button" class="btn primary small" data-goto="settings" data-sec="gasolineras-adheridas-a-club-mapfre">Importar la lista oficial</button>
      ${onlyMapfre ? html`<button type="button" class="btn small" data-show-all="1">Ver todas las gasolineras</button>` : ''}</div>
      ${s.count ? statsHtml(s) : ''}`;
  }
  const tv = program?.trebolValue ?? 1;
  if (company) return companySummaryHtml(s, { litres, fuel, capLeft, onlyMapfre, cmp: companyCmp ?? {}, tv, radiusKm, enRuta });
  const c = comparison ?? {};
  const [inTitle, outTitle] = FILTER_TITLES[tipo] ?? FILTER_TITLES.all;
  const zona = donde(radiusKm, enRuta);
  const card = (r, title, cls, closed = null) => r
    ? html`<button class="best ${cls} branded b-${brandStyle(r.station.brand).key}" data-open="${r.station.id}">
        <span class="label">${title}</span>
        <strong>${brandTile(r.station.brand, 'xs')}${r.station.brand}</strong>
        <span class="small">${r.station.address} · ${km(r.station.offRouteKm ?? r.station.distanceKm)}${closedNote(r.open)}</span>
        <span class="big">${eurL(r.price)}</span>
        <span class="small">${r.descuento > 0 ? html`💳 ${eurL(r.pagado)} con tu descuento` : r.mapfre ? html`🍀 ${eurL(r.effective)} con el ${pct(r.percent)} en tréboles` : 'sin tréboles'}</span>
        <span class="small cost">Coste real: <b>${eur(r.totalCost)}</b>${r.detourCost > 0.005 ? html` (desvío ${eur(r.detourCost)})` : ''}</span>
        ${closedAlt(closed, eurL(closed?.price))}
      </button>`
    : html`<div class="best ${cls} none"><span class="label">${title}</span><span class="small">Ninguna ${enRuta ? 'en la ruta' : 'en la zona'}</span></div>`;

  let verdict = '';
  const i = c.bestIn, o = c.bestOut;
  if (i && o) {
    const tre = i.treboles * tv;
    verdict = c.saving >= 0
      ? html`✅ <b>Te merecen la pena los tréboles:</b> en ${i.station.brand} ahorras <b>${eur(c.saving)}</b> frente a ${o.station.brand}.`
      : html`❌ <b>No te merecen la pena:</b> ${o.station.brand} te sale <b>${eur(-c.saving)} más barata</b> que ${i.station.brand}, aunque cuentes sus ${eur(tre)} en tréboles.`;
  } else if (!i) {
    verdict = html`<p class="verdict bad">No hay ninguna gasolinera ${FILTER_NOUNS[tipo] ?? FILTER_NOUNS.all} ${zona.en}: ${zona.amplia}${tipo !== 'all' ? ' o cambia el filtro' : ''}. Debajo tienes las demás.</p>`;
  } else if (!o) {
    verdict = html`<p class="small muted">Todas las gasolineras de la zona están en el filtro: no hay con qué comparar.</p>`;
  }
  // Si falta una de las dos, la otra a lo ancho (sin un recuadro vacío al lado).
  const tarjetas = html`
      <div class="best-grid ${i && o ? '' : 'single'}">
        ${i || !o ? card(i, inTitle, 'mapfre', c.closedIn) : ''}
        ${o || !i ? card(o, outTitle, 'other', c.closedOut) : ''}
      </div>
      <p class="small muted">Precio grande: el del surtidor. Se ordenan por lo que te cuesta de verdad al llegar: ${litres} L al precio con tréboles + el combustible de ir y volver. Cambia los litros y el consumo en Ajustes → Tus vehículos.</p>`;
  // El veredicto a la vista; las dos tarjetas, plegadas debajo (ya lo resume «Te aconsejo»).
  return html`
    ${i && o
      ? html`<details class="comparar"><summary class="verdict ${c.saving >= 0 ? 'good' : 'bad'}">${verdict} <span class="ver-mas">Ver</span></summary>${tarjetas}</details>`
      : html`${verdict}${tarjetas}`}
    ${Number.isFinite(capLeft) && i && !i.rule?.noCap && capLeft < i.price * litres
      ? html`<p class="small warn">Hoy solo te quedan ${eur(capLeft)} con tréboles por el tope de 100 € al día y 300 € a la semana: los precios con tréboles ya lo tienen en cuenta.</p>`
      : ''}
    ${s.count ? statsHtml(s) : html`<div class="empty">Ninguna gasolinera de la lista oficial en esta zona con ${fuelLabel(fuel)} (o con el tipo elegido).
      ${onlyMapfre ? html`<button type="button" class="btn small" data-show-all="1">Ver todas las gasolineras</button>` : ''}</div>`}`;
}

/**
 * Resumen en el modo «Más tréboles»: el carburante no sale de tu bolsillo, así
 * que la mejor para ti es la que más tréboles te da. Se enseña también cuánto
 * le cuesta al tercero frente a la más barata, para no pasarse.
 */
/** Dónde se busca, para los avisos de «no hay ninguna»: cerca (con su radio) o a lo largo de la ruta. */
function donde(radiusKm, enRuta) {
  if (enRuta) return { en: 'a lo largo de la ruta', amplia: 'amplía el desvío máximo' };
  return { en: radiusKm ? `en ${km(radiusKm)} a la redonda` : 'en esta zona', amplia: 'amplía el radio' };
}

function companySummaryHtml(s, { litres, fuel, capLeft, onlyMapfre, cmp, tv, radiusKm, enRuta }) {
  const zona = donde(radiusKm, enRuta);
  const b = cmp.best, ch = cmp.cheapest;
  const card = (r, title, cls, big, line, closed = null, closedWhat = '') => r
    ? html`<button class="best ${cls} branded b-${brandStyle(r.station.brand).key}" data-open="${r.station.id}">
        <span class="label">${title}</span>
        <strong>${brandTile(r.station.brand, 'xs')}${r.station.brand}</strong>
        <span class="small">${r.station.address} · ${km(r.station.offRouteKm ?? r.station.distanceKm)}${closedNote(r.open)}</span>
        <span class="big">${big}</span>
        <span class="small">${line}</span>
        ${closedAlt(closed, closedWhat)}
      </button>`
    : html`<div class="best ${cls} none"><span class="label">${title}</span><span class="small">Ninguna ${enRuta ? 'en la ruta' : 'en la zona'}</span></div>`;
  let verdict;
  if (b) {
    const extra = cmp.extraForCompany ?? 0;
    verdict = html`<p class="verdict good">🤝 <b>Paga un tercero:</b> reposta en ${nombreFrase(b.station, ch?.station)} y te llevas <b>${num2(b.treboles)} tréboles</b>
      (${eur(b.treboles * tv)} de descuento en tu seguro) sin poner un euro.
      ${extra > 0.005 && ch
        ? html`Al tercero le cuesta ${eur(extra)} más que ${nombreFrase(ch.station, b.station)} (${eur(b.pumpCost)} frente a ${eur(ch.pumpCost)}, desvío incluido).`
        : 'Además es la que menos le cuesta al tercero.'}</p>`;
  } else {
    verdict = html`<p class="verdict bad">No hay ninguna adherida que dé tréboles ${zona.en}: hoy no ganas nada. ${zona.amplia[0].toUpperCase() + zona.amplia.slice(1)} o ve a la que te venga mejor.</p>`;
  }
  return html`
    <div class="best-grid">
      ${card(b, 'Mejor para ti (más tréboles)', 'mapfre', b ? `+${num2(b.treboles)} 🍀` : '', b ? html`surtidor ${eurL(b.price)} · ${pct(b.percent)} en tréboles` : '', cmp.closedBest, cmp.closedBest ? `+${num2(cmp.closedBest.treboles)} 🍀` : '')}
      ${card(ch, 'Más barata para el tercero', 'other', ch ? eurL(ch.price) : '', ch ? (ch.treboles > 0 ? html`+${num2(ch.treboles)} tréboles para ti` : 'sin tréboles para ti') : '', cmp.closedCheapest, cmp.closedCheapest ? eurL(cmp.closedCheapest.price) : '')}
    </div>
    ${verdict}
    <p class="small muted">Más tréboles: el carburante no sale de tu bolsillo. La lista pone primero las que más tréboles te dan y, entre iguales, la que menos le cuesta al tercero (${litres} L más el desvío).</p>
    ${Number.isFinite(capLeft) && b && !b.rule?.noCap && capLeft < b.price * litres
      ? html`<p class="small warn">El tope de 100 € al día y 300 € a la semana es de tu carnet, también en «Más tréboles»: hoy solo te quedan ${eur(capLeft)} con tréboles.</p>`
      : ''}
    ${s.count ? statsHtml(s) : html`<div class="empty">Ninguna gasolinera en esta zona con ${fuelLabel(fuel)}.
      ${onlyMapfre ? html`<button type="button" class="btn small" data-show-all="1">Ver todas las gasolineras</button>` : ''}</div>`}`;
}

/**
 * Tarjeta «Te aconsejo»: una sola gasolinera, la mejor para ti según el modo,
 * con el porqué en una frase y botones para verla o ir.
 */
export function recommendHtml(rec, { litres, tv = 1, route = false, rangeKm = null, viaje = null, sinConfirmar = null, capLeft = Infinity } = {}) {
  if (!rec?.best) return '';
  const b = rec.best;
  const st = b.station;
  const where = route
    ? `km ${Math.round(st.alongKm ?? 0)} de la ruta · desvío ${km(st.offRouteKm ?? 0)}`
    : `${km(st.distanceKm ?? 0)}${Number.isFinite(b.etaMin) ? ` · ${minutos(b.etaMin)} de ida` : ''}`;
  let why;
  if (rec.company) {
    why = b.treboles > 0
      ? html`Paga un tercero y tú te llevas <b>${num2(b.treboles)} tréboles</b> (${eur(b.treboles * tv)}) con ${litres} L.
        ${rec.extraForCompany > 0.005
          ? html`Al tercero le cuesta ${eur(rec.extraForCompany)} más que la más barata (${nombreFrase(rec.cheapestForCompany.station, st)}).`
          : 'Y es la que menos le cuesta al tercero.'}`
      : html`${capLeft < 0.005
        ? 'Ya has llegado al tope de tréboles (100 € al día o 300 € a la semana)'
        : 'Ninguna abierta da tréboles por aquí'}: esta es la que menos le cuesta al tercero (${eur(b.pumpCost)} con ${litres} L).`;
  } else {
    const nearestIsBest = rec.nearest.station.id === st.id;
    const rv = rec.rival;
    // Tréboles sí o no: lo que de verdad te ahorras frente a la mejor del otro lado.
    const vsTreboles = rv && rec.savingVsRival > 0.005
      ? (b.treboles > 0
        ? html`<b>Con tréboles compensa:</b> te ahorras ${eur(rec.savingVsRival)} frente a la mejor sin tréboles (${rv.station.brand}, ${eur(rv.totalCost)}).`
        : html`<b>Aquí no hay tréboles, pero no te compensan:</b> aunque cuentes los ${eur(rv.treboles * tv)} en tréboles de ${rv.station.brand}, allí pagarías ${eur(rv.totalCost)}. Te ahorras <b>${eur(rec.savingVsRival)}</b>.`)
      : '';
    // A la vista, lo que cuesta y lo que ahorras; el resto del porqué, plegado (en el coche se lee de un vistazo).
    const ahorro = nearestIsBest
      ? 'Además es la más cercana.'
      : rec.savingVsNearest > 0.005
        ? html`Ahorras <b>${eur(rec.savingVsNearest)}</b> frente a la más cercana (${rec.nearest.station.brand}, ${km(rec.nearest.station.offRouteKm ?? rec.nearest.station.distanceKm)}).`
        : '';
    const masDetalle = html`${vsTreboles}
      ${rec.litroMasBarato
        ? html` El litro más barato en surtidor está en <b>${rec.litroMasBarato.station.brand}</b> (${eurL(rec.litroMasBarato.price)}, a ${km(rec.litroMasBarato.station.offRouteKm ?? rec.litroMasBarato.station.distanceKm)}), pero con el desvío te sale ${eur(rec.litroMasBarato.totalCost - b.totalCost)} más.`
        : rec.savingVsNext != null && rec.savingVsNext < 0.3 && rec.next ? html` ${rec.next.station.brand} sale casi igual (${eur(rec.savingVsNext)} más).` : ''}`;
    const hayDetalle = !!(vsTreboles || rec.litroMasBarato || (rec.savingVsNext != null && rec.savingVsNext < 0.3 && rec.next));
    why = html`Te cuesta <b>${eur(b.totalCost)}</b> con ${litres} L${b.treboles > 0 ? html`, con ${eur(b.treboles * tv)} en tréboles ya descontados` : ''}${
      b.detourCost > 0.005 ? html` y el desvío incluido` : ''}.
      ${ahorro}
      ${rec.cierraAntes ? html`<span class="muted">${rec.cierraAntes.station.brand} (${eur(rec.cierraAntes.totalCost)}) sale mejor, pero cierra antes de que llegues.</span>` : ''}
      ${hayDetalle ? html`<details class="porque"><summary>¿Por qué esta?</summary>${masDetalle}</details>` : ''}`;
  }
  return html`
  <div class="advise branded b-${brandStyle(st.brand).key} ${rec.company ? 'company' : ''}">
    <span class="hero-mark" aria-hidden="true">${brandWord(st.brand)}</span>
    <span class="label">${rec.company ? '🍀 Te aconsejo (más tréboles)' : '💶 Te aconsejo (mejor precio)'}${rangeKm != null && route ? ` · antes del km ${Math.round(rangeKm)}` : ''}</span>
    <button type="button" class="advise-main" data-open="${st.id}">
      <strong>${brandTile(st.brand, 'sm')}${b.mapfre ? '🍀 ' : ''}${st.brand}</strong>
      <span class="small">${st.address} · ${st.locality ?? ''} · ${where}${b.open === true ? ' · abierta' : ''}</span>
      <span class="big">${rec.company && b.treboles > 0 ? `+${num2(b.treboles)} 🍀` : eurL(b.price)}${b.descuento > 0 ? html`<small class="tre-lbl">💳 ${eurL(b.pagado)} con tu descuento</small>` : !rec.company && b.mapfre ? html`<small class="tre-lbl">🍀 ${eurL(b.effective)} con tréboles</small>` : ''}</span>
    </button>
    ${sinTreboles(b) ? html`<p class="sin-treb-aviso">⚠️ <b>Aquí no ganas tréboles:</b> ${sinTreboles(b)}.</p>` : ''}
    ${sinConfirmar && (b.treboles > 0 || rec.rival?.treboles > 0)
      ? html`<p class="sin-treb-aviso oferta-sin-confirmar">⚠️ <b>Oferta sin confirmar:</b> las condiciones de Club MAPFRE eran hasta el ${date(sinConfirmar)}. Sigo contando los tréboles con ellas hasta que se confirmen las nuevas.</p>`
      : ''}
    <div class="small why">${why}</div>
    <div class="row wrap">
      <button type="button" class="btn small" data-open="${st.id}">Ver ficha</button>
      ${viaje
        ? html`<a class="btn small primary" data-ir="${st.id}" target="_blank" rel="noopener" href="${viaje}" title="Google Maps hasta el destino, parando en esta gasolinera">🧭 Ir con esta parada</a>
          <a class="btn small" data-ir="${st.id}" target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&destination=${st.lat},${st.lon}">Solo a la gasolinera</a>`
        : html`<a class="btn small primary" data-ir="${st.id}" target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&destination=${st.lat},${st.lon}">Cómo llegar</a>`}
    </div>
  </div>`;
}

/** Tarjeta «¿reposto hoy o espero al 6 %?». */
export function adviceHtml(a, { litres }) {
  if (!a || a.extra <= 0) return '';
  if (a.boostNow) {
    return html`<div class="advice on">🍀 <b>Hoy es día de ${a.percent} %</b>${a.daysLeft > 1 ? html` (quedan ${a.daysLeft} días)` : ' (último día)'}: si te toca repostar este mes, hazlo ahora. Con ${litres} L ganas ${eur(a.extra)} más en tréboles que el resto del mes.</div>`;
  }
  return html`<div class="advice">📅 <b>¿Puedes esperar ${a.days} ${a.days === 1 ? 'día' : 'días'}?</b> El ${date(a.nextBoost)} vuelve el ${a.percent} %: con ${litres} L ganarías ${eur(a.extra)} más en tréboles, si los precios no cambian.
    <button type="button" class="btn small" data-action="ics">Recordármelo en el calendario</button></div>`;
}

function navLinks(st) {
  const ll = `${st.lat},${st.lon}`;
  return html`
    <a class="btn" data-ir="${st.id}" target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&destination=${ll}">Google Maps</a>
    <a class="btn" data-ir="${st.id}" target="_blank" rel="noopener" href="https://waze.com/ul?ll=${ll}&navigate=yes">Waze</a>
    <a class="btn" data-ir="${st.id}" target="_blank" rel="noopener" href="https://maps.apple.com/?daddr=${ll}">Apple Maps</a>`;
}

/** Píldora «▼ 4,2 cts vs media»: cuánto se aparta del precio medio de la zona que ves. */
function vsAvg(price, avg) {
  if (price == null || !(avg > 0)) return '';
  const cts = Math.round((price - avg) * 1000) / 10;
  if (Math.abs(cts) < 0.1) return html`<span class="hero-pill">＝ en la media</span>`;
  const n = Math.abs(cts).toLocaleString('es-ES', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  return cts < 0
    ? html`<span class="hero-pill good" title="Más barata que la media de la zona">▼ ${n} cts vs media</span>`
    : html`<span class="hero-pill bad" title="Más cara que la media de la zona">▲ ${n} cts vs media</span>`;
}

const SOURCE_TEXT = {
  official: 'Está en la lista oficial del mapa de Club MAPFRE.',
  brand: 'Por la marca, según las condiciones publicadas.',
  approx: 'Por la marca, sin confirmar: compruébalo en el mapa oficial o con «Tu experiencia».',
  manual: 'La has marcado tú como adherida.',
};

export function detailHtml(st, { settings, official, favorite, fecha, note = null, capLeft = Infinity, now = new Date(), areaAvg = null }) {
  const { program, overrides, fuel, litres } = settings;
  const rule = findRule(st, program, overrides, official);
  const p = percentFor(rule, now);
  const status = openStatus(st.schedule, now);
  const ov = overrides[st.id];
  // Con «gasolina», la 95 o la 98 más barata de aquí.
  const fuelKey = claveDePrecio(st.prices, fuel);
  const price = fuelKey ? st.prices[fuelKey] : undefined;
  const eligible = fuelEligible(program, fuel);
  const rows = FUELS.filter((f) => st.prices[f.key] != null).map((f) => {
    const v = st.prices[f.key];
    const withT = rule && fuelEligible(program, f.key)
      ? eurL(effectivePrice(v, p, program.trebolValue, { amountEur: v * litres, program }))
      : '—';
    const prev = st.prev?.[f.key];
    return html`<tr class="${f.key === fuelKey ? 'sel' : ''}"><td>${f.label}</td><td>${eurL(v)} ${prev != null ? changeChip(Math.round((v - prev) * 1000) / 1000) : ''}</td><td>${withT}</td></tr>`;
  });
  // Carburantes que no están en la lista conocida
  for (const [k, v] of Object.entries(st.prices)) {
    if (!FUELS.some((f) => f.key === k)) rows.push(html`<tr><td>${k}</td><td>${eurL(v)}</td><td>—</td></tr>`);
  }
  const dto = descuentoDe(st.brand, settings.descuentosMarca);
  const miDto = price == null ? null : compararDescuento({
    price, dto, conTreboles: rule && fuelEligible(program, fuelKey ?? fuel) && p > 0 ? effectivePrice(price, p, program.trebolValue, { amountEur: price * litres, program }) : null,
  });
  const covered = official?.provinces?.includes(st.idProvincia);
  const amount = price != null ? price * litres : 0;
  const bs = brandStyle(st.brand);
  const capped = rule?.noCap ? amount : Math.max(0, Math.min(eligibleAmount(amount, program), capLeft));
  return html`
  <form method="dialog" class="sheet-head brand-hero b-${bs.key}">
    <span class="hero-mark" aria-hidden="true">${brandWord(st.brand)}</span>
    <div class="hero-top" tabindex="0" role="group" aria-label="Datos de la gasolinera">
      <span class="hero-pill">${status.open === true ? '● ' : ''}${status.label}</span>
      ${price != null ? html`<span class="hero-pill">⛽ ${fuelLabel(fuelKey ?? fuel)} · ${eurL(price)}</span>` : ''}
      ${vsAvg(price, areaAvg)}
      ${rule && eligible && p > 0 ? html`<span class="hero-pill lime">🍀 ${pct(p)}</span>` : ''}
    </div>
    <div class="hero-row">
      <span class="hero-tile ${bs.logo ? `has-logo ${bs.logoShape}` : ''}" aria-hidden="true">${bs.logo ? html`<img src="${bs.logo}" alt="" decoding="async">` : bs.mono}</span>
      <div class="hero-text">
        <h2>${st.brand}</h2>
        <p class="small">${st.address}, ${st.postalCode} ${st.locality} (${st.province})</p>
      </div>
      <button class="btn icon" value="close" aria-label="Cerrar">✕</button>
    </div>
  </form>
  <div class="sheet-body">
    <div class="quick-actions">
      <a class="btn primary" data-ir="${st.id}" target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&destination=${st.lat},${st.lon}">🧭 Cómo llegar</a>
      <button class="btn" data-action="refuel">⛽ Repostaje</button>
      <button class="btn ${favorite ? 'sel-fav' : ''}" data-action="fav" aria-pressed="${favorite}">${favorite ? '★' : '☆'} Favorita</button>
    </div>
    <p class="small muted">🕒 ${st.schedule || 'Sin horario publicado'}</p>
    ${st.saleType === 'R' ? html`<p class="warn small">Venta restringida: solo para socios o clientes de esta estación (cooperativas, flotas…).</p>` : ''}

    <div class="mapfre-box ${rule ? 'yes' : 'no'} ${rule?.source === 'brand' ? 'approx' : ''}">
      ${rule
        ? html`<p><b>🍀 Club MAPFRE: ${rule.name}</b></p>
               <p class="small">${isApprox(rule) ? SOURCE_TEXT.approx : SOURCE_TEXT[rule.source] ?? ''}</p>
               ${rule.ventajas ? html`<p class="small">Ventaja según el mapa oficial: <b>${rule.ventajas}</b></p>` : ''}
               ${rule.needsCard
                 ? html`<p class="warn small">💳 Con el carnet de socio aquí <b>no ganas tréboles</b>: el 6 % es solo pagando con la <b>Tarjeta Repsol Carburante</b> de MAPFRE. Si la tienes, actívala en Ajustes → Condiciones.</p>`
                 : eligible && price != null
                 ? html`<p>Hoy te devuelve el <b>${pct(p)}</b> en tréboles: ${num2(treblesFor(capped, p))} tréboles por ${litres} L de ${fuelLabel(fuel)} (${eur(amount)})${capped < amount ? html` <span class="small">— solo cuentan ${eur(capped)} por el tope de 100 €/día y 300 €/semana</span>` : ''}.</p>`
                 : html`<p class="warn small">El ${fuelLabel(fuel)} no da tréboles (el GLP y el GNC están excluidos).</p>`}
               ${programExpired(program, now)
                 ? html`<p class="warn small">⚠️ <b>Oferta sin confirmar:</b> las condiciones de Club MAPFRE eran hasta el ${date(program.validUntil)}. Sigo contando los tréboles con ellas hasta que se confirmen las nuevas.</p>`
                 : ''}
               ${rule.needsCard ? '' : html`<p class="small muted">${rule.requirement ?? program.requirement ?? DEFAULT_PROGRAM.requirement}</p>`}`
        : html`<p><b>No consta como adherida a Club MAPFRE</b>${covered ? html` en la lista oficial de ${provinciaName(st.idProvincia)}` : ' con tus reglas actuales'}.</p>`}
      <div class="row wrap">
        ${ov !== 'in' && !rule ? html`<button class="btn small" data-action="mark-in">Marcar como adherida</button>` : ''}
        ${ov !== 'out' && rule ? html`<button class="btn small" data-action="mark-out">Marcar como NO adherida</button>` : ''}
        ${ov ? html`<button class="btn small" data-action="mark-clear">Quitar mi marca</button>` : ''}
        ${rule ? html`<button class="btn small primary" data-action="card">🪪 Enseñar carnet</button>` : ''}
        <a class="btn small" target="_blank" rel="noopener" href="${program.officialMapUrl ?? DEFAULT_PROGRAM.officialMapUrl}">Ver mapa oficial ↗</a>
      </div>
    </div>

    <div class="experience">
      <p><b>Tu experiencia aquí</b>${note?.date ? html` <span class="small muted">(${date(note.date)})</span>` : ''}</p>
      <div class="row wrap">
        <button class="btn small ${note?.verdict === 'ok' ? 'sel-ok' : ''}" data-action="verdict-ok" aria-pressed="${note?.verdict === 'ok'}">✓ Me dieron tréboles</button>
        <button class="btn small ${note?.verdict === 'ko' ? 'sel-ko' : ''}" data-action="verdict-ko" aria-pressed="${note?.verdict === 'ko'}">✗ No me los dieron</button>
      </div>
      <label class="field"><span>Nota (solo la ves tú)</span>
        <textarea id="station-note" rows="2" maxlength="500" placeholder="Ej.: piden el carnet físico, el QR no funciona…">${note?.note ?? ''}</textarea></label>
    </div>

    <table class="prices">
      <thead><tr><th>Carburante</th><th>Surtidor</th><th>Con tréboles</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>
    ${miDto ? html`<p class="small muted dto-ficha">${miDto.usa
      ? html`💳 Con tu descuento de ${st.brand} (−${String(Math.round(dto * 1000) / 10).replace('.', ',')} cts/L) pagas <b>${eurL(miDto.con)}</b> en ${fuelLabel(fuelKey ?? fuel)}. No se suma a los tréboles: cuenta lo que más te ahorre.`
      : html`💳 Aquí los tréboles te ahorran más que tu descuento de ${st.brand} (no se suman).`}</p>` : ''}

    <h3>Evolución del precio (${fuelLabel(fuelKey ?? fuel)})</h3>
    <div id="history-chart" class="history"><p class="muted small">Cargando histórico…</p></div>

    <p class="small muted actions">Ir con otro navegador:</p>
    <div class="row wrap">
      ${raw(navLinks(st).value)}
    </div>
    <div class="row wrap actions">
      <button class="btn" data-action="share">Compartir</button>
      <button class="btn" data-action="hide-brand">🙈 Ocultar esta marca</button>
    </div>
    <p class="small muted">Precios del Ministerio para la Transición Ecológica · ${fecha ?? ''} · ID ${st.id}</p>
  </div>`;
}
