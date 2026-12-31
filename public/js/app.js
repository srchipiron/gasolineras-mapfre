// Aplicación principal: búsqueda, mapa, lista y pestañas.

import { brandId, brandWord } from '/shared/marcas.js';
import { api } from './api.js';
import './pump.js';
import { createMap } from './map.js';
import { html, eurL, eur, km, duration, todayISO, date, parseFecha, fuentePrecios, avisoMinisterio, mejorOpcionHtml, hora } from './format.js';
import { resultItem, summaryHtml, detailHtml, adviceHtml, recommendHtml } from './render.js';
import { lineChart } from './chart.js';
import {
  loadSettings, saveSettings, loadFavorites, loadLog, isFavorite, toggleFavorite, loadLocalOfficial, loadNotes, saveNotes,
  loadLastNearby, saveLastNearby, loadTracks, saveTracks, newId, recordarBorrado, KEYS,
} from './store.js';
import { parseTrack } from '/shared/track.js';
import { enlaceViaje } from '/shared/viaje.js';
import { pedirCerca, historialDeGitHub, juntarSeries, cambioSemana } from '/shared/cerca.js';
import { abrirBienvenida, debeMostrar } from './bienvenida.js';
import { crearToast } from './toast.js';
import { avisoGuardados, tituloEspera, toastSinRespuesta, notaEspera, fuenteCaida } from '/shared/conexion.js';
import { leerRecientes, apuntarReciente, quitarReciente } from './recientes.js';
import { planStops, abiertasAlPasar, paradaOpcional, locateOnRoute, routeProgress, stopAlertKey, arrivalAt, departureDate, DEFAULT_RIDE_KMH } from '/shared/plan.js';
import { isOpenAt } from '/shared/horario.js';
import { cumulativeKm, isHere, shouldRelocate } from '/shared/geo.js';
import { renderFavorites, renderFavStrip, checkAlerts } from './views/favorites.js';
import { renderTrend } from './views/trend.js';
import { setupInstallBanner, onInstallChange } from './install.js';
import { renderLog, exportLogCsv } from './views/log.js';
import { renderSettings, importEntries, abrirSeccion } from './views/settings.js';
import { openRefuel } from './views/refuel.js';
import { openCard } from './views/card.js';
import { iniciarSync } from './sync.js';
import { pintarEstadoSync } from './views/sincronizar.js';
import {
  enrich, filterResults, ordenarLista, cerradasAlFinal, paraElViaje, summarize, compareFilter, compareCompany, recommend, SORTS, COMPANY_SORTS, OFFICIAL_FILTERS,
} from '/shared/ranking.js';
import { MODES, isCompany, sortKey, routeSortKey, routeSorts, switchMode } from '/shared/modo.js';
import { FUELS, fuelLabel, carburantesParaElegir, precioDe, claveDePrecio } from '/shared/fuels.js';
import {
  isBoostDay, percentFor, daysUntilBoost, programExpired, activePromos, combineOfficial, emptyOfficial, DEFAULT_PROGRAM,
  capStatus, waitAdvice, fuelEligible, isoDay,
} from '/shared/treboles.js';
import { boostReminderIcs } from '/shared/ics.js';
import { selectVehicle, syncActiveVehicle } from '/shared/vehiculos.js';
import { iniciarAtras } from './atras.js';
import { resumenFiltros, leerFiltros } from './filtros.js';
import { apuntarIda, leerIda, olvidarIda, aPreguntar, caducada } from './vuelta.js';

const $ = (sel, el = document) => el.querySelector(sel);
const DEFAULT_CENTER = { lat: 40.4168, lon: -3.7038, label: 'Madrid (ubicación por defecto)' };

// La copia de GitHub tiene precios de verdad: nunca en el modo demostración (en este ordenador).
const COPIA_GITHUB = !/^(localhost|127\.|\[::1\])/.test(location.hostname);
// En iPhone, :active (botón «pulsado») solo se pinta si la página escucha toques.
document.addEventListener('touchstart', () => {}, { passive: true });
const state = {
  settings: loadSettings(),
  favorites: loadFavorites(),
  log: loadLog(),
  notes: loadNotes(),
  status: null,
  serverOfficial: emptyOfficial(), // config/adheridas.json del servidor
  localOfficial: loadLocalOfficial(), // importada en este dispositivo
  official: null, // unión de las dos
  pendingMarks: new Map(),
  center: null,
  nearby: null, // respuesta de /api/stations
  nearbyKey: null, // búsqueda a la que corresponde nearby
  staleSince: null, // si nearby es la lista guardada de otra vez, cuándo se guardó
  route: null, // respuesta de /api/route (o /api/track) + etiquetas
  tracks: loadTracks(), // rutas propias (GPX/KML)
  plan: null, // último plan de repostaje calculado en la ruta
  planFromStart: false, // ignorar el último llenado y planificar desde el km 0
  progress: null, // dónde estás en la ruta abierta: { lat, lon, km, offKm, at }
  follow: null, // modo «Seguir»: { id, wake, lastAt, lastKm, alerted }
  departTime: null, // «HH:MM» de salida del plan (null = ahora)
  tab: 'results',
  computed: { nearby: [], route: [] },
};

// ---------------------------------------------------------------- utilidades
const avisos = crearToast(() => $('#toast'));
const toast = (msg, ms, opciones) => avisos.mostrar(msg, ms, opciones);

const persist = () => saveSettings(state.settings);

/** Gasolineras que cuentan como adheridas (tipos elegidos + marcas a mano). */
function countableOfficial() {
  const types = state.settings.program.officialTypes ?? ['colaboradora'];
  const list = Object.values(state.official?.stations ?? {}).filter((v) => v.tipo === 'manual' || types.includes(v.tipo)).length;
  return list + Object.values(state.settings.overrides).filter((v) => v === 'in').length;
}

/** Euros que aún dan tréboles hoy según tus repostajes registrados. */
const capLeftToday = () => capStatus(todayISO(), state.log, state.settings.program).left;

function download(name, content, type) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function downloadReminder() {
  const p = state.settings.program;
  const rule = p.official ?? DEFAULT_PROGRAM.official;
  const a = waitAdvice({ price: 1, litres: 1, program: p });
  const startISO = a.boostNow ? todayISO(new Date(new Date().getFullYear(), new Date().getMonth(), rule.boostFromDay)) : a.nextBoost;
  download('dias-6-por-ciento-treboles.ics', boostReminderIcs({
    startISO, fromDay: rule.boostFromDay, toDay: rule.boostToDay, percent: rule.boostPercent,
  }), 'text/calendar;charset=utf-8');
  toast('Abre el fichero para añadir el recordatorio a tu calendario 📅');
}

/** Guarda tu experiencia en una gasolinera y la usa como marca de adherida. */
function setVerdict(st, verdict) {
  const prev = state.notes[st.id] ?? {};
  const next = { ...prev, verdict: prev.verdict === verdict ? null : verdict, date: todayISO() };
  state.notes = { ...state.notes, [st.id]: next };
  saveNotes(state.notes);
  const s = state.settings;
  if (next.verdict === 'ok') s.overrides[st.id] = 'in';
  else if (next.verdict === 'ko') s.overrides[st.id] = 'out';
  persist();
  recompute();
}

function computeList(stations, sort) {
  const s = state.settings;
  const enriched = enrich(stations, {
    fuel: s.fuel, program: s.program, overrides: s.overrides, official: state.official, litres: s.litres, consumption: s.consumption,
    capLeft: capLeftToday(), descuentos: s.descuentosMarca,
  });
  // Todas las gasolineras (para comparar) y las que se ven en la lista.
  const all = filterResults(enriched, { openNow: s.openNow, hideRestricted: s.hideRestricted, hiddenBrands: s.hiddenBrands });
  const tipo = s.officialFilter ?? 'all';
  const filtered = filterResults(all, { onlyMapfre: s.onlyMapfre, tipo, hideRestricted: false });
  return {
    results: ordenarLista(filtered, sort),
    summary: summarize(filtered),
    comparison: compareFilter(all, { tipo }),
    companyCmp: isCompany(s) ? compareCompany(all, { tipo }) : null,
    // La que te aconseja la app: entre todas (no solo las del filtro).
    recommendation: recommend(all, { company: isCompany(s), tipo }),
    all,
  };
}

/** Opciones comunes del resumen (cambian con el modo «Mejor precio» / «Más tréboles»). */
function summaryOpts(comparison, companyCmp, extra = {}) {
  const s = state.settings;
  return {
    litres: s.litres, fuel: s.fuel, program: s.program, capLeft: capLeftToday(),
    onlyMapfre: s.onlyMapfre, officialCount: countableOfficial(), comparison, tipo: s.officialFilter ?? 'all',
    company: isCompany(s), companyCmp, ...extra,
  };
}

/** Filas que se pintan de golpe; el resto, con «Ver más» (95 tarjetas eran una página de 12.000 px). */
const PAGINA_LISTA = 20;

function renderList(el, results, mode, limit = PAGINA_LISTA) {
  const s = state.settings;
  const shown = results.slice(0, limit);
  const quedan = results.length - shown.length;
  el.innerHTML = html`${shown.map((r, i) => resultItem(r, i, { litres: s.litres, mode, markMode: s.markMode, company: isCompany(s), favorite: isFavorite(state.favorites, r.station.id), note: state.notes[r.station.id] }))}${
    quedan > 0 ? html`<li class="more"><button type="button" class="btn" data-more>Ver ${Math.min(quedan, PAGINA_LISTA)} más <span class="muted small">(quedan ${quedan})</span></button></li>` : ''}`;
  bindOpeners(el, results);
  el.querySelector('[data-more]')?.addEventListener('click', () => {
    const y = window.scrollY;
    renderList(el, results, mode, limit + PAGINA_LISTA);
    window.scrollTo(0, y);
    el.querySelectorAll('.result')[limit]?.focus({ preventScroll: true });
  });
}

function bindOpeners(root, results) {
  const byId = new Map(results.map((r) => [r.station.id, r]));
  root.querySelectorAll('[data-mark]').forEach((b) =>
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      const r = byId.get(b.dataset.mark);
      if (r) toggleMark(r);
    }),
  );
  root.querySelectorAll('[data-id]').forEach((li) => {
    const open = () => {
      const r = byId.get(li.dataset.id);
      if (r) { map.focus(r.station.id); openDetail(r.station); }
    };
    li.addEventListener('click', open);
    // Solo cuando el foco está en la fila (Intro en «＋ Adherida» marcaba y además abría la ficha).
    li.addEventListener('keydown', (e) => {
      if (e.target !== li || (e.key !== 'Enter' && e.key !== ' ')) return;
      e.preventDefault();
      open();
    });
    // En el ordenador: al pasar el ratón por la lista se resalta en el mapa.
    if (canHover) {
      li.addEventListener('mouseenter', () => map.highlight(li.dataset.id));
      li.addEventListener('mouseleave', () => map.highlight(null));
    }
  });
}

const canHover = window.matchMedia?.('(hover: hover) and (pointer: fine)').matches ?? false;

/** Y al revés: el ratón sobre un pin del mapa resalta su fila en la lista. */
function hoverRow(id) {
  document.querySelectorAll('.result.hl').forEach((li) => li.classList.remove('hl'));
  if (id) document.querySelectorAll(`.result[data-id="${CSS.escape(id)}"]`).forEach((li) => li.classList.add('hl'));
}

function bindSummaryLinks(root, results) {
  root.querySelectorAll('[data-goto]').forEach((b) => b.addEventListener('click', () => {
    selectTab(b.dataset.goto);
    if (b.dataset.sec) setTimeout(() => abrirSeccion(b.dataset.sec)?.scrollIntoView({ behavior: 'smooth' }), 50);
  }));
  root.querySelectorAll('[data-show-all]').forEach((b) =>
    b.addEventListener('click', () => {
      state.settings.onlyMapfre = false;
      $('#only-mapfre').checked = false;
      persist();
      recompute();
    }),
  );
  root.querySelectorAll('[data-open]').forEach((el) =>
    el.addEventListener('click', (e) => {
      e.preventDefault();
      const r = results.find((x) => x.station.id === el.dataset.open);
      if (r) { map.focus(r.station.id); openDetail(r.station); }
    }),
  );
}

// ---------------------------------------------------------------- recalcular y pintar
function recompute({ fit = false } = {}) {
  const s = state.settings;
  if (state.nearby) {
    const { results, summary, comparison, companyCmp, recommendation, all } = computeList(state.nearby.stations, s[sortKey(s)]);
    state.computed.nearby = results;
    state.areaAvg = summary.avg ?? null; // para «vs media» en la ficha
    summary.recommended = recommendation?.best ?? null; // se destaca en el mapa
    // «Te aconsejo» va lo primero de la lista (antes de «¿Puedes esperar?» y la tendencia); el resumen, junto a la lista.
    $('#recommend').innerHTML = recommendHtml(recommendation, { litres: s.litres, tv: s.program.trebolValue ?? 1, sinConfirmar: ofertaSinConfirmar(), capLeft: capLeftToday() });
    $('#summary').innerHTML = summaryHtml(summary, summaryOpts(comparison, companyCmp, { radiusKm: state.nearby.radiusKm }));
    renderBestStrip(recommendation, all);
    renderAdvice(summary);
    renderFreshness();
    renderTrend(ctx);
    renderFavStrip(ctx);
    renderList($('#results'), results, 'nearby');
    bindSummaryLinks($('#recommend'), all);
    bindSummaryLinks($('#summary'), all);
    if (state.tab !== 'route') {
      map.showResults(results, summary, { center: state.nearby.center, radiusKm: state.nearby.radiusKm, fit });
    }
  }
  if (state.route) renderRoute({ fit: false });
}

/** Quita la franja «Te aconsejo» (y su hueco «Buscando…») cuando no hay precios que enseñar. */
function ocultarFranja() {
  const el = $('#best-strip');
  if (el) { el.innerHTML = ''; el.hidden = true; }
}

/** Franja de arriba con la gasolinera aconsejada (solo móvil y solo en «Cerca»). */
function renderBestStrip(rec, all) {
  const el = $('#best-strip');
  if (!el) return;
  el.innerHTML = mejorOpcionHtml(rec);
  if (el.innerHTML) bindSummaryLinks(el, all); // se abre igual que la tarjeta «Te aconsejo»: con la lista completa
  el.hidden = state.tab !== 'results' || !el.innerHTML;
}

function renderAdvice(summary) {
  const s = state.settings;
  const el = $('#advice');
  const price = summary.bestMapfre?.price ?? summary.median;
  if (!summary.count || !price || !fuelEligible(s.program, s.fuel)) {
    el.innerHTML = '';
    return;
  }
  el.innerHTML = adviceHtml(waitAdvice({ price, litres: s.litres, program: s.program }), { litres: s.litres });
  el.querySelector('[data-action=ics]')?.addEventListener('click', downloadReminder);
}

/** Gasto en carburante del viaje con el consumo del vehículo en uso. */
function tripCostHtml(distanceKm, summary, list) {
  const s = state.settings;
  // Al precio de la gasolinera que te aconseja la app (según el modo).
  const best = summary.recommended ?? paraElViaje(list, { company: isCompany(s) });
  if (!distanceKm || !s.consumption || !best) return '';
  const litres = (distanceKm * s.consumption) / 100;
  const v = s.vehicles?.find((x) => x.id === s.vehicleId);
  if (isCompany(s)) {
    // El tercero paga el surtidor; los tréboles del repostaje son tuyos.
    const cost = litres * best.price;
    return html`<p class="trip-cost small">🤝 <b>Gasto del viaje (lo paga un tercero)</b>${v ? ` (${v.icon} ${v.name}, ${String(s.consumption).replace('.', ',')} L/100 km)` : ''}:
      unos ${Math.round(litres)} L de ${fuelLabel(s.fuel)} ≈ <b>${eur(cost)}</b> en ${best.station.brand} · ida y vuelta ${eur(cost * 2)}.
      ${best.treboles > 0 ? `Tú te llevas unos ${eur(cost * best.percent / 100 * (s.program.trebolValue ?? 1))} en tréboles.` : ''}</p>`;
  }
  const cost = litres * best.effective;
  return html`<p class="trip-cost small">⛽ <b>Gasto del viaje</b>${v ? ` (${v.icon} ${v.name}, ${String(s.consumption).replace('.', ',')} L/100 km)` : ''}:
    unos ${Math.round(litres)} L de ${fuelLabel(s.fuel)} ≈ <b>${eur(cost)}</b> al precio de ${best.station.brand}${best.treboles > 0 ? ' con tréboles' : ''}
    · ${eur(litres * summary.avg)} a precio medio de la ruta · ida y vuelta ${eur(cost * 2)}.</p>`;
}

/**
 * Desde dónde se planifica. En las rutas siempre se sale con el depósito
 * lleno: desde el inicio o, si hoy has llenado en una gasolinera de la ruta,
 * desde ahí.
 */
function planStart(r) {
  if (!state.planFromStart) {
    const fill = state.log.find((e) => e.stationId && e.date === todayISO());
    const st = fill && r.stations.find((x) => x.id === fill.stationId);
    if (st) {
      return {
        startKm: st.alongKm ?? 0, startOffKm: st.offRouteKm ?? 0, entryId: fill.id,
        text: `Has llenado hoy en ${st.brand} (km ${Math.round(st.alongKm ?? 0)} de la ruta): sales de ahí con el depósito lleno`,
        fromFill: true,
      };
    }
  }
  return { startKm: 0, text: 'Sales del inicio con el depósito lleno' };
}

const hm = hora;

/** Velocidad media: la del navegador de rutas o, en un track propio, la tuya. */
function rideKmh(r) {
  if (r.route.durationMin > 0) return r.route.distanceKm / (r.route.durationMin / 60);
  const v = Number(state.settings.rideKmh);
  return v >= 20 && v <= 130 ? v : DEFAULT_RIDE_KMH;
}

/** «📍 Dónde estoy»: por qué km de la ruta vas y cuánto falta para la próxima parada. */
function progressHtml(plan, r, tankL, consumption) {
  const p = state.progress;
  const btn = state.follow
    ? html`<button type="button" class="btn small following" data-follow>⏹ Dejar de seguir</button>`
    : html`<button type="button" class="btn small" data-where>📍 ${p ? 'Actualizar' : 'Dónde estoy'}</button> <button type="button" class="btn small" data-follow>▶️ Seguir</button>`;
  if (!p) return html`<p class="small plan-where">${btn}${state.follow ? html` <span class="muted">Buscando tu GPS…</span>` : ''}</p>`;
  const when = new Date(p.at).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
  if (p.offKm > 3) return html`<p class="small plan-where range-note warn">${btn} Estás a ${km(p.offKm)} de la ruta (${when}).</p>`;
  const g = routeProgress(plan, p.km, { tankL, consumption, totalKm: r.route.distanceKm });
  if (g.before) return html`<p class="small plan-where range-note">${btn} Vas por el km <b>${Math.round(p.km)}</b>; el plan empieza en el km ${Math.round(g.startKm)}, donde llenaste (${when}).</p>`;
  const next = g.next
    ? html`Próxima parada: <b>${g.next.r.station.brand}</b> en <b>${km(g.toNextKm)}</b> (km ${Math.round(g.next.km)}, hacia las ${hm(new Date(Date.now() + (g.toNextKm / rideKmh(r)) * 3600000))})`
    : html`Ya no tienes que parar: quedan ${km(g.toEndKm)} hasta el final`;
  return html`<p class="small plan-where range-note ${g.low ? 'warn' : 'ok'}">${btn} Vas por el km <b>${Math.round(p.km)}</b> de ${Math.round(r.route.distanceKm)} (${when}). ${next}.
    Si has llenado donde decía el plan, llevas unos <b>${String(g.fuelL).replace('.', ',')} L</b>${g.low ? ' ⚠️ ya en reserva' : ''}.</p>`;
}

/**
 * A qué hora pasas por cada km de la ruta: desde la hora de salida elegida («Salgo a las…») o desde ahora y, en marcha,
 * desde donde vas. La usan el plan y la lista («Cierra antes de llegar»), para que digan lo mismo.
 */
function horaDePaso(r) {
  const start = planStart(r);
  const kmh = rideKmh(r);
  const depart = departureDate(state.departTime);
  // En marcha (con tu posición en la ruta), las horas se cuentan desde donde estás.
  const pr = state.progress;
  if (!state.departTime && pr && pr.offKm <= 3 && pr.km > start.startKm) depart.date = new Date(Date.now() - ((pr.km - start.startKm) / kmh) * 3600000);
  const passAt = (km) => arrivalAt(depart.date, km, { startKm: start.startKm, kmh });
  return { start, kmh, depart, passAt };
}

/** Plan de repostaje «tipo Tesla» en la ruta (ver shared/plan.js). */
function routePlan(r, all) {
  const s = state.settings;
  const tankL = Number(s.litres), consumption = Number(s.consumption);
  if (!(tankL > 0) || !(consumption > 0)) return { plan: null, html: '' };
  // Solo valen las gasolineras abiertas a la hora a la que pasas por ellas.
  const { start, kmh, depart, passAt } = horaDePaso(r);
  const tv = s.program?.trebolValue ?? 1;
  const topeHoy = isCompany(s) ? Infinity : capStatus(isoDay(depart.date), state.log, s.program).left;
  const plan = planStops(all, {
    totalKm: r.route.distanceKm, tankL, consumption, ...start,
    priceOf: isCompany(s) ? (x) => x.price : (x) => x.effective,
    // El tope de tréboles del día en que sales se reparte entre las paradas (en «Más tréboles» paga un tercero:
    // el plan busca el surtidor más barato y el tope no cambia nada).
    ...(isCompany(s) ? {} : {
      capLeft: topeHoy,
      pumpOf: (x) => x.pagado ?? x.price,
      rebateOf: (x) => ((x.percent ?? 0) / 100) * tv,
    }),
    isOpen: (x) => isOpenAt(x.station.schedule, passAt(x.station.alongKm ?? 0)) !== false,
  });
  if (!plan) return { plan: null, html: '' };
  plan.start = start;
  const timeRow = html`<p class="small plan-time">🕒 Salgo a las <input type="time" data-depart value="${state.departTime ?? hm(depart.date)}" aria-label="Hora de salida">${depart.tomorrow ? ' (mañana)' : ''}${r.route.durationMin ? '' : html` a <input type="number" data-kmh min="20" max="130" step="5" inputmode="numeric" value="${Math.round(kmh)}" aria-label="Velocidad media"> km/h de media`}.
      ${plan.closedSkipped ? html`<span class="muted">${plan.closedSkipped} de la ruta estarán cerradas cuando pases.</span>` : ''}</p>`;
  const v = s.vehicles?.find((x) => x.id === s.vehicleId);
  const head = html`<h3>${v?.icon ?? '⛽'} Plan de repostaje <span class="muted small">(${v ? `${v.name}: ` : ''}depósito ${tankL} L · ${String(consumption).replace('.', ',')} L/100 km)</span></h3>
    <p class="small">${start.text} · te da para unos <b>${Math.round(plan.rangeKm)} km</b>.
      ${start.fromFill ? html`<button type="button" class="link small" data-plan-start>Planificar desde el inicio</button>` : state.planFromStart ? html`<button type="button" class="link small" data-plan-fill>Desde mi último llenado</button>` : ''}</p>`;
  const where = plan.ok ? progressHtml(plan, r, tankL, consumption) : '';
  const doneKm = state.progress && state.progress.offKm <= 3 ? state.progress.km + 0.3 : -1;
  let body;
  if (!plan.ok) {
    body = html`<p class="small range-note warn">⚠️ No llegas al final: hay un tramo sin gasolineras a tu alcance y te quedarías hacia el km ${Math.round(plan.reachKm)}. Amplía el «Desvío máximo» o lleva una garrafa.</p>`;
  } else if (!plan.stops.length) {
    body = html`<p class="small range-note ok">✅ No necesitas parar: llegas al final con unos ${String(plan.endLitres).replace('.', ',')} L.</p>`;
  } else {
    const opcional = paradaOpcional(plan, r.route.distanceKm)
      ? html`<p class="small range-note ok">✅ No te hace falta parar para llegar: ${plan.stops.length === 1 ? 'esta parada es' : 'estas paradas son'} solo para llenar más barato.</p>`
      : '';
    body = html`${opcional}<ol class="plan-stops">${plan.stops.map((p, i) => html`<li><button type="button" class="plan-stop${p.km <= doneKm ? ' done' : ''}" data-open="${p.r.station.id}">
        <span><b>${p.km <= doneKm ? '✔️ ' : `${i + 1}. `}km ${Math.round(p.km)} · ${p.r.mapfre ? '🍀 ' : ''}${p.r.station.brand}</b> <span class="muted small">${p.r.station.locality ?? ''}${p.r.station.offRouteKm > 0.3 ? ` · desvío ${km(p.r.station.offRouteKm)}` : ''}</span><br>
        <span class="small">Llegas con ~${String(p.arriveL).replace('.', ',')} L · llenas ~${String(p.fillL).replace('.', ',')} L a ${eurL(p.price)}${p.capped ? ' (ya en el tope de tréboles)' : ''} ≈ <b>${eur(p.cost)}</b> · pasas hacia las ${hm(passAt(p.km))}${isOpenAt(p.r.station.schedule, passAt(p.km)) === null ? ' (horario desconocido)' : ''}</span></span>
      </button></li>`)}</ol>
      ${(() => {
        const pendientes = plan.stops.filter((p) => p.km > doneKm).map((p) => p.r.station);
        const url = pendientes.length ? enlaceViaje(r.route.polyline, pendientes) : null;
        return url ? html`<p><a class="btn primary small" target="_blank" rel="noopener" href="${url}">🧭 Abrir el viaje en Google Maps (${pendientes.length === 1 ? 'con la parada' : `con las ${pendientes.length} paradas`})</a></p>` : '';
      })()}
      <p class="small muted">Total: ~${Math.round(plan.litres)} L ≈ <b>${eur(plan.cost)}</b>${plan.refPrice ? ` (a precio típico de la ruta, ${eur(plan.litres * plan.refPrice)})` : ''} · llegas con ~${String(plan.endLitres).replace('.', ',')} L.</p>
      ${Number.isFinite(topeHoy) && topeHoy < (s.program?.cap?.perDay ?? Infinity) && plan.stops.some((p) => p.r.percent > 0 || p.capped)
        ? html`<p class="small muted">🍀 ${depart.tomorrow ? 'Mañana' : 'Hoy'} te quedan ${eur(topeHoy)} que dan tréboles (tope de 100 € al día y 300 € a la semana): el plan los reparte entre las paradas.</p>`
        : ''}`;
  }
  const como = html`<details class="porque"><summary>Cómo lo calculo</summary><ul class="small">
      <li>Con la reserva (15 %), entras en reserva hacia el km ${Math.round(plan.emptyKm)}${plan.emptyKm >= r.route.distanceKm ? ' (después del final)' : ''}. Las paradas se eligen para gastar menos sin bajar nunca de la reserva.</li>
      <li>Solo te mando a gasolineras abiertas a la hora a la que pasas por ellas.</li>
      <li>«📍 Dónde estoy» te dice por qué km vas y cuánto falta. «▶️ Seguir» se actualiza solo, no apaga la pantalla y vibra 5 km antes de cada parada.</li>
    </ul></details>`;
  return { plan, html: html`<div class="plan-card">${head}${timeRow}${where}${body}${como}</div>` };
}

/**
 * Con una ruta en pantalla, el formulario (origen, destino, desvío, orden, recientes y «Mis rutas») se pliega:
 * queda la línea «Madrid → Valencia ✎ Cambiar» y el plan sube. Al tocar «Cambiar», vuelve.
 */
function plegarFormRuta() {
  const el = $('#route-edit');
  if (el) el.hidden = !!state.route && !state.routeEditing;
}

function renderRoute({ fit }) {
  const s = state.settings;
  const r = state.route;
  const { results, summary, comparison, companyCmp, recommendation, all } = computeList(r.stations, s[routeSortKey(s)]);
  const advice = recommendation;
  state.areaAvg = summary.avg ?? null;
  summary.recommended = advice?.best ?? null;
  const planned = routePlan(r, all);
  state.plan = planned.plan;
  // Si hay que parar, el plan ya es el consejo: no se aconseja otra gasolinera suelta.
  const planRules = !!planned.plan?.ok && planned.plan.stops.length > 0;
  if (planRules) summary.recommended = null;
  // Las paradas del plan se destacan en el mapa.
  summary.planIds = new Set((planned.plan?.stops ?? []).map((p) => p.r.station.id));
  // Las que estarán cerradas cuando pases, al final de la lista (con su etiqueta «Cierra antes de llegar»).
  state.computed.route = cerradasAlFinal(abiertasAlPasar(results, horaDePaso(r).passAt));
  $('#route-summary').innerHTML = html`
    <div class="route-head"><p>${r.toLabel ? html`<b>${r.fromLabel}</b> → <b>${r.toLabel}</b>` : html`🏍️ <b>${r.fromLabel}</b>`}<br>
      <span class="small">${km(r.route.distanceKm)}${r.route.durationMin ? ` · ${duration(r.route.durationMin)}` : ''} · ${results.length} gasolineras a menos de ${km(r.corridorKm)} de la ruta</span></p>
      ${state.routeEditing ? '' : html`<button type="button" class="btn small" data-route-cambiar aria-controls="route-edit">✎ Cambiar</button>`}</div>
    ${planned.html}
    ${tripCostHtml(r.route.distanceKm, summary, state.computed.route)}
    ${planRules ? '' : recommendHtml(advice, { litres: s.litres, tv: s.program.trebolValue ?? 1, route: true, sinConfirmar: ofertaSinConfirmar(), capLeft: capLeftToday(),
      viaje: advice?.best ? enlaceViaje(r.route.polyline, [advice.best.station]) : null })}
    ${summaryHtml(summary, summaryOpts(comparison, companyCmp, { enRuta: true }))}`;
  renderList($('#route-results'), state.computed.route, 'route');
  bindSummaryLinks($('#route-summary'), all);
  plegarFormRuta();
  $('#route-summary [data-route-cambiar]')?.addEventListener('click', () => {
    state.routeEditing = true;
    plegarFormRuta();
    renderRoute({ fit: false });
    $('#route-edit').scrollIntoView({ block: 'start', behavior: 'smooth' });
    $('#route-to').focus({ preventScroll: true });
  });
  $('#route-summary [data-plan-start]')?.addEventListener('click', () => { state.planFromStart = true; renderRoute({ fit: false }); });
  $('#route-summary [data-plan-fill]')?.addEventListener('click', () => { state.planFromStart = false; renderRoute({ fit: false }); });
  $('#route-summary [data-where]')?.addEventListener('click', whereAmI);
  $('#route-summary [data-follow]')?.addEventListener('click', () => (state.follow ? stopFollow() : startFollow()));
  $('#route-summary [data-depart]')?.addEventListener('change', (e) => { state.departTime = e.target.value || null; renderRoute({ fit: false }); });
  $('#route-summary [data-kmh]')?.addEventListener('change', (e) => {
    const v = Number(e.target.value);
    if (v >= 20 && v <= 130) { state.settings.rideKmh = v; persist(); }
    renderRoute({ fit: false });
  });
  state.routeSummary = summary;
  if (state.tab === 'route') {
    map.showResults(results, summary, { fit: false });
    if (fit) map.showRoute(r.route.polyline);
  }
}

/** Si las condiciones de tréboles ya han vencido, la fecha en que vencieron (se sigue calculando con ellas); si no, null. */
function ofertaSinConfirmar(now = new Date()) {
  return programExpired(state.settings.program, now) ? state.settings.program.validUntil : null;
}

function renderBoost() {
  const rule = state.settings.program.official ?? DEFAULT_PROGRAM.official;
  const el = $('#boost-banner');
  const now = new Date();
  if (programExpired(state.settings.program, now)) {
    el.className = 'boost warn';
    el.textContent = `⚠️ Oferta sin confirmar: las condiciones de Club MAPFRE eran hasta el ${date(state.settings.program.validUntil)}. La app sigue contando los tréboles con ellas.`;
    return;
  }
  if (isBoostDay(rule, now)) {
    el.className = 'boost on';
    el.textContent = `🍀 Hoy te devuelven el ${percentFor(rule, now)} % en tréboles (días ${rule.boostFromDay} a ${rule.boostToDay})`;
  } else {
    const d = daysUntilBoost(rule, now);
    el.className = 'boost';
    el.textContent = `🍀 Hoy ${percentFor(rule, now)} % en tréboles · el ${rule.boostPercent} % vuelve en ${d} ${d === 1 ? 'día' : 'días'}`;
  }
  const promos = activePromos(state.settings.program, now);
  $('#promo-banner').hidden = !promos.length;
  $('#promo-banner').textContent = promos.map((p) => `🎁 ${p.text}`).join(' · ');
}

/** Marca o desmarca una estación como adherida desde la lista (modo marcar). */
function toggleMark(r) {
  const s = state.settings;
  const id = r.station.id;
  const ov = s.overrides[id];
  if (r.adherida) {
    if (ov === 'in') delete s.overrides[id];
    else s.overrides[id] = 'out';
  } else if (ov === 'out') delete s.overrides[id];
  else s.overrides[id] = 'in';
  persist();
  recompute();
}

function setOfficial() {
  state.official = combineOfficial(state.serverOfficial, state.localOfficial);
  renderFreshness();
}

// ---------------------------------------------------------------- carga de datos
/** Identifica una búsqueda: lugar, radio, carburante y si se ocultan las restringidas. */
function nearbyKey() {
  const s = state.settings, c = state.center;
  return `${c.lat.toFixed(4)},${c.lon.toFixed(4)}|${s.radiusKm}|${s.fuel}|${s.hideRestricted ? 1 : 0}`;
}

function agoText(d) {
  const min = Math.round((Date.now() - d.getTime()) / 60000);
  if (min < 1) return 'hace un momento';
  if (min < 60) return `hace ${min} min`;
  if (min < 24 * 60) return `hace ${Math.round(min / 60)} h`;
  return `del ${d.toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })}`;
}

/** Aviso de que se ven los precios guardados de la última vez. */
function showStale(mode, err = null) {
  const el = $('#stale-banner');
  if (!mode || !state.staleSince) { el.hidden = true; return; }
  const when = new Date(state.staleSince);
  const hhmm = when.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
  const what = html`Precios guardados de las ${hhmm} (${agoText(when)})`;
  el.innerHTML = mode === 'error'
    ? html`⚠️ Sin conexión con el servidor. ${what}. <button type="button" class="link" data-retry>Reintentar</button>`
    : html`🕒 ${what}. ${mode === 'waking' ? avisoGuardados(navigator.onLine, err?.status, err?.message) : 'Actualizando…'}`;
  el.querySelector('[data-retry]')?.addEventListener('click', () => { retries = 0; loadNearby({ fit: false }); });
  el.classList.toggle('error', mode === 'error');
  el.hidden = false;
}

async function loadNearby({ fit = true } = {}) {
  clearTimeout(reintento);
  if (!state.center) return;
  const s = state.settings;
  const key = nearbyKey();
  if (state.nearbyKey !== key) {
    // Mientras llega la respuesta, se enseña la última lista guardada de esta misma búsqueda.
    const saved = loadLastNearby();
    if (saved?.key === key && saved.data?.stations?.length) {
      state.nearby = saved.data;
      state.nearbyKey = key;
      state.staleSince = saved.savedAt;
      recompute({ fit });
      fit = false;
      showStale('loading');
    } else {
      state.nearbyKey = null;
      state.staleSince = null;
      showStale(null);
      // El aviso va donde luego sale «Te aconsejo» (y no en la lista): al llegar los precios se sustituye
      // en su sitio, en vez de bajar empujado por lo que se pinta encima (salto de pantalla).
      $('#recommend').innerHTML = '';
      $('#summary').innerHTML = html`<p class="empty" role="status">Buscando gasolineras…</p>`;
      $('#results').innerHTML = '';
    }
  }
  try {
    const params = { lat: state.center.lat, lon: state.center.lon, radius: s.radiusKm, fuel: s.fuel, publicOnly: s.hideRestricted };
    // Si el servidor está dormido, los precios llegan antes de la copia de GitHub (shared/cerca.js).
    const { data, servidor } = await pedirCerca(params, { pedirServidor: (p) => api.stations(p), usarGitHub: COPIA_GITHUB });
    if (nearbyKey() !== key) return; // mientras tanto se cambió la búsqueda
    // Cuando el servidor por fin conteste, sus datos sustituyen a los de la copia sin que se note.
    servidor?.then((d) => {
      if (nearbyKey() !== key || !d?.stations) return;
      state.nearby = d;
      saveLastNearby({ key, savedAt: new Date().toISOString(), data: d });
      recompute({ fit: false });
      refreshStatus();
    }).catch(() => {});
    state.nearby = data;
    state.nearbyKey = key;
    state.staleSince = null;
    showStale(null);
    saveLastNearby({ key, savedAt: new Date().toISOString(), data });
    recompute({ fit });
    retries = 0;
    wakeSince = null;
    // Si al abrir la app el servidor aún estaba descargando, ahora ya tiene datos.
    if (data.via !== 'github' && (!state.status?.ready || state.status.fecha !== state.nearby.fecha)) refreshStatus();
  } catch (err) {
    if (nearbyKey() !== key) return;
    ultimoFallo = err;
    // 503: el servidor está descargando los precios (unos 20 s al arrancar).
    // 502/504 o sin respuesta: Render gratuito se está despertando (hasta 1 min).
    const waking = !err.status || [502, 503, 504].includes(err.status);
    if (waking && retries < 50) {
      retries++;
      wakeSince ??= Date.now();
      if (state.staleSince) showStale('waking', err);
      else {
        const secs = Math.round((Date.now() - wakeSince) / 1000);
        $('#recommend').innerHTML = '';
        $('#summary').innerHTML = '';
        // Sin cobertura o con la descarga fallida, la franja no puede seguir «buscando».
        if (!navigator.onLine || fuenteCaida(err.status, err.message)) ocultarFranja();
        $('#results').innerHTML = html`<li class="empty">⏳ ${tituloEspera(navigator.onLine, err.status, err.message)}… se reintenta solo${secs >= 5 ? ` (${secs} s)` : ''}.<br><span class="small muted">${notaEspera(navigator.onLine, err.status, err.message)}</span></li>`;
      }
      // Un solo reintento pendiente: antes cada búsqueda nueva o «Reintentar» añadía otra cadena en paralelo.
      clearTimeout(reintento);
      reintento = setTimeout(() => { if (nearbyKey() === key) loadNearby({ fit }); }, 5000);
      return;
    }
    if (state.staleSince) { showStale('error'); return; }
    $('#recommend').innerHTML = '';
    $('#summary').innerHTML = '';
    ocultarFranja();
    $('#results').innerHTML = html`<li class="empty error">No se pudieron cargar los precios: ${err.message} <button type="button" class="btn small" id="retry">Reintentar</button></li>`;
    $('#retry')?.addEventListener('click', () => { retries = 0; loadNearby({ fit }); });
  }
}
let retries = 0;
let ultimoFallo = null; // para que «Actualizar» diga por qué no hay precios
let reintento = null;
let wakeSince = null;

/** Botón «🔄 Actualizar»: vuelve a descargar todo y busca versión nueva de la app. */
async function syncNow() {
  const btn = $('#sync');
  btn.disabled = true;
  btn.classList.add('spinning');
  btn.setAttribute('aria-label', 'Actualizando…');
  retries = 0;
  navigator.serviceWorker?.getRegistration?.().then((r) => r?.update()).catch(() => {});
  try {
    state.serverOfficial = await api.adheridas();
    setOfficial();
  } catch { /* sin conexión: se queda la lista que hubiera */ }
  // Que el servidor descargue ahora los precios del Ministerio si los suyos
  // tienen más de 5 minutos (tarda unos segundos).
  try { await api.refresh(); } catch { /* despertándose o sin conexión */ }
  await refreshStatus();
  await loadNearby({ fit: false });
  refreshTab(state.tab);
  btn.disabled = false;
  btn.classList.remove('spinning');
  btn.setAttribute('aria-label', 'Actualizar');
  const d = parseFecha(state.nearby?.fecha);
  if (state.nearby && !state.staleSince && !retries) {
    toast(d ? `✓ Precios del Ministerio de las ${d.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })} (${agoText(d)})` : '✓ Precios actualizados');
  } else toast(toastSinRespuesta(navigator.onLine, ultimoFallo?.status, ultimoFallo?.message), 5000);
}

/**
 * Precios en vivo: cada 2 minutos (y al volver a la app) se pregunta al
 * servidor de cuándo son sus precios; si tiene unos más nuevos que los que se
 * ven, se vuelve a cargar la lista sin mover el mapa.
 */
async function checkLive() {
  if (document.hidden || !state.nearby || state.nearbyKey == null) return;
  try {
    const s = await api.status();
    state.status = { ...state.status, ...s };
    if (s.fecha && s.fecha !== state.nearby.fecha) await loadNearby({ fit: false });
    else renderFreshness();
  } catch { /* sin conexión: se sigue viendo lo que hay */ }
}

/**
 * Línea «a simple vista» bajo los filtros: hace cuánto son los precios que
 * ves (los del Ministerio, que el servidor descarga cada 30 min) y de cuándo
 * es la lista de adheridas.
 */
function renderFreshness() {
  const el = $('#freshness');
  if (!el) return;
  const fecha = state.nearby?.fecha ?? state.status?.fecha;
  const d = parseFecha(fecha);
  const min = d ? (Date.now() - d.getTime()) / 60000 : null;
  const prices = d ? agoText(d) : 'sin datos todavía';
  const old = min != null && min > 3 * 60; // más de 3 horas: algo va mal
  const o = state.official;
  const n = Object.keys(o?.stations ?? {}).length;
  const list = o?.updatedAt ? `${date(o.updatedAt)}${n ? ` (${n.toLocaleString('es-ES')})` : ''}` : '—';
  // La lista del mapa oficial con más de 2 meses: toca actualizarla.
  const listDays = o?.updatedAt ? (Date.now() - new Date(`${o.updatedAt}T12:00:00`).getTime()) / 86400000 : null;
  const listOld = listDays != null && listDays > 60;
  el.className = `freshness small ${old ? 'warn' : ''}`;
  // Precios leídos de la copia de GitHub mientras el servidor despierta (shared/cerca.js).
  const src = state.nearby?.via === 'github'
    ? { origen: 'copia en GitHub', fuente: 'El servidor está despertando: mientras tanto, los precios salen de la copia que se guarda en GitHub cada 30 minutos' }
    : fuentePrecios(state.status);
  el.innerHTML = html`<span title="Precios del Ministerio para la Transición Ecológica${fecha ? `: ${fecha}` : ''}">⏱ Precios: <b>${prices}</b></span>
    ${src.origen ? html`<span title="${src.fuente}">📡 Origen: <b>${src.origen}</b></span>` : ''}
    <span class="${listOld ? 'warn' : ''}" title="Lista de gasolineras adheridas del mapa oficial de Club MAPFRE">🍀 Adheridas: <b>${list}</b>${listOld ? html` · <a href="#" data-update-list>actualizar</a>` : ''}</span>`;
  renderMinisterioBanner(d, min);
  el.querySelector('[data-update-list]')?.addEventListener('click', (e) => {
    e.preventDefault();
    selectTab('settings');
    setTimeout(() => {
      abrirSeccion(document.getElementById('actualizar-a-mano'));
      document.getElementById('actualizar-a-mano')?.setAttribute('open', '');
      document.getElementById('update-list')?.scrollIntoView({ behavior: 'smooth' });
    }, 50);
  });
}

/** Aviso fijo arriba: el Ministerio no responde y los precios que se ven ya no son de ahora (ver avisoMinisterio). */
function renderMinisterioBanner(d, min) {
  const el = $('#ministerio-banner');
  if (!el) return;
  if (!state.status?.stale) { el.hidden = true; return; }
  const hhmm = d ? d.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' }) : null;
  const aviso = avisoMinisterio(state.status, hhmm, min);
  if (!aviso) { el.hidden = true; return; }
  el.innerHTML = html`<b>${aviso.titulo}</b><span class="sub">${aviso.detalle}</span>`;
  el.title = aviso.ayuda;
  el.hidden = false;
}

async function refreshStatus() {
  const wasReady = !!state.status?.ready;
  try {
    state.status = await api.status();
  } catch {
    return;
  }
  renderFreshness();
  $('#demo-banner').hidden = !state.status.demo;
  if (state.status.ready && !wasReady) {
    // Al arrancar el servidor la lista de carburantes llega vacía: se rellena ahora.
    try {
      const fuels = await api.fuels();
      if (fuels.length) { fillFuelSelect(fuels); syncControls(); }
    } catch { /* se queda la lista completa */ }
  }
  if (state.tab === 'settings') renderSettings(ctx);
}

/** Sitúa tu posición (GPS) en la ruta abierta y actualiza el plan. */
function whereAmI(e) {
  const r = state.route;
  if (!r?.route?.polyline?.length) return;
  if (!navigator.geolocation) return toast('Tu navegador no permite obtener la ubicación');
  const btn = e?.currentTarget;
  btn?.classList.add('busy');
  navigator.geolocation.getCurrentPosition(
    (pos) => {
      btn?.classList.remove('busy');
      if (state.route !== r) return;
      applyPosition(pos.coords.latitude, pos.coords.longitude);
    },
    (err) => {
      btn?.classList.remove('busy');
      toast(err.code === 1 ? 'Permiso de ubicación denegado.' : 'No se pudo obtener tu ubicación.');
    },
    { enableHighAccuracy: true, timeout: 15000, maximumAge: 30000 },
  );
}

/** Coloca una posición del GPS en la ruta abierta, avisa de la parada y repinta. */
function applyPosition(lat, lon, { live = false } = {}) {
  const r = state.route;
  if (!r?.route?.polyline?.length) return;
  r.cum ??= cumulativeKm(r.route.polyline);
  const prev = state.progress?.km ?? null;
  state.progress = { lat, lon, ...locateOnRoute(lat, lon, r.route.polyline, r.cum, prev), at: Date.now() };
  const f = state.follow;
  if (f && state.plan?.ok && state.progress.offKm <= 3) {
    const s = state.settings;
    const g = routeProgress(state.plan, state.progress.km, { tankL: Number(s.litres), consumption: Number(s.consumption), totalKm: r.route.distanceKm });
    const key = stopAlertKey(g, f.alerted);
    if (key) {
      f.alerted.add(key);
      navigator.vibrate?.([300, 150, 300]);
      toast(`⛽ Parada en ${km(g.toNextKm)}: ${g.next.r.station.brand} (km ${Math.round(g.next.km)})`);
    }
  }
  // En marcha se repinta como mucho cada 10 s o cada 300 m, para no gastar batería.
  if (live && f && Date.now() - f.lastAt < 10000 && Math.abs(state.progress.km - (f.lastKm ?? -99)) < 0.3) return;
  if (f) { f.lastAt = Date.now(); f.lastKm = state.progress.km; }
  renderRoute({ fit: false });
  map.showUser(lat, lon);
}

/** Pantalla siempre encendida mientras sigues la ruta (si el navegador lo permite). */
async function keepAwake() {
  const f = state.follow;
  if (!f || document.hidden || f.wake) return;
  try {
    f.wake = await navigator.wakeLock?.request('screen');
    f.wake?.addEventListener?.('release', () => { if (state.follow === f) f.wake = null; });
  } catch { /* sin permiso o sin soporte: se sigue igual */ }
}

/** Modo «Seguir»: el GPS va actualizando por qué km vas. */
function startFollow() {
  if (!navigator.geolocation) return toast('Tu navegador no permite obtener la ubicación');
  const r = state.route;
  const f = { id: null, wake: null, lastAt: 0, lastKm: null, alerted: new Set() };
  state.follow = f;
  f.id = navigator.geolocation.watchPosition(
    (pos) => { if (state.follow === f && state.route === r) applyPosition(pos.coords.latitude, pos.coords.longitude, { live: true }); },
    (err) => {
      if (state.follow !== f) return;
      if (err.code === 1) { toast('Permiso de ubicación denegado.'); stopFollow(); }
    },
    { enableHighAccuracy: true, maximumAge: 5000, timeout: 30000 },
  );
  keepAwake();
  renderRoute({ fit: false });
  toast('Siguiendo tu ruta: la pantalla se queda encendida.');
}

function stopFollow({ render = true } = {}) {
  const f = state.follow;
  if (!f) return;
  state.follow = null;
  if (f.id != null) navigator.geolocation?.clearWatch(f.id);
  f.wake?.release?.().catch(() => {});
  if (render && state.route) renderRoute({ fit: false });
}

function setCenter(lat, lon, label, { gps = false } = {}) {
  state.center = gps ? { lat, lon, label, gps: true } : { lat, lon, label };
  state.settings.lastLocation = state.center;
  persist();
  $('#location-label').textContent = `📍 ${label}`;
  map.showUser(lat, lon);
  return loadNearby();
}

function locate({ silent = false } = {}) {
  if (!silent) avisos.quitarPista();
  return new Promise((resolve) => {
    if (!navigator.geolocation) {
      if (!silent) toast('Tu navegador no permite obtener la ubicación');
      return resolve(false);
    }
    $('#locate').classList.add('busy');
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        $('#locate').classList.remove('busy');
        await setCenter(pos.coords.latitude, pos.coords.longitude, 'Tu ubicación', { gps: true });
        resolve(true);
      },
      (err) => {
        $('#locate').classList.remove('busy');
        if (!silent) {
          toast(err.code === 1
            ? 'Permiso de ubicación denegado. Escribe una dirección.'
            : 'No se pudo obtener tu ubicación (la web necesita HTTPS).');
        }
        resolve(false);
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 },
    );
  });
}

/**
 * Al abrir la app: si la última búsqueda fue «cerca de mí» y el móvil ya dio
 * permiso de ubicación, mira dónde estás ahora (sin preguntar nada) y, si te
 * has movido, busca alrededor de ti. Si buscaste una dirección, la respeta.
 */
async function refreshHere(last) {
  if (!isHere(last) || !navigator.geolocation) return;
  try {
    const perm = await navigator.permissions?.query({ name: 'geolocation' });
    if (!perm || perm.state !== 'granted') return;
  } catch { return; }
  navigator.geolocation.getCurrentPosition(
    async (pos) => {
      const { latitude: lat, longitude: lon } = pos.coords;
      if (!shouldRelocate(last, { lat, lon })) return;
      // Si mientras tanto has buscado otra cosa, no se toca.
      if (state.center?.lat !== last.lat || state.center?.lon !== last.lon) return;
      await setCenter(lat, lon, 'Tu ubicación', { gps: true });
      toast('📍 Te has movido: ahora ves las gasolineras de donde estás');
    },
    () => {},
    { enableHighAccuracy: false, timeout: 15000, maximumAge: 120000 },
  );
}

async function geocodeFirst(q) {
  const { results } = await api.geocode(q);
  if (!results.length) throw new Error(`No se encontró «${q}»`);
  return results[0];
}

async function onSearch(e) {
  e.preventDefault();
  avisos.quitarPista();
  const q = $('#q').value.trim();
  if (!q) return;
  const box = $('#suggestions');
  // Que se vea que está buscando (con Render dormido o un buscador lento tarda y parecía que no hacía nada).
  const btn = e.submitter ?? document.querySelector('#search-form button[type=submit]');
  const textoBoton = btn?.textContent;
  if (btn) { btn.disabled = true; btn.textContent = 'Buscando…'; }
  try {
    const { results } = await api.geocode(q);
    if (!results.length) return toast(`No se encontró «${q}»`);
    if (results.length === 1) {
      box.hidden = true;
      selectTab('results');
      return setCenter(results[0].lat, results[0].lon, results[0].label);
    }
    box.innerHTML = html`${results.map((r, i) => html`<li><button type="button" data-i="${i}">${r.label}</button></li>`)}`;
    box.hidden = false;
    box.querySelectorAll('button').forEach((b) =>
      b.addEventListener('click', () => {
        const r = results[Number(b.dataset.i)];
        box.hidden = true;
        $('#q').value = r.label.split(',').slice(0, 2).join(',');
        selectTab('results');
        setCenter(r.lat, r.lon, r.label);
      }),
    );
  } catch (err) {
    toast(`No se pudo buscar «${q}»: ${err.message}. Prueba otra vez en un momento.`);
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = textoBoton; }
  }
}

/** Destinos recientes bajo el formulario de la ruta: un toque y se vuelve a buscar. */
function renderRecientes() {
  const el = $('#route-recent');
  if (!el) return;
  const lista = leerRecientes();
  el.hidden = !lista.length;
  el.innerHTML = lista.length ? html`<span class="small muted">🕘 Recientes:</span>${lista.map((d) => html`<span class="reciente">
    <button type="button" class="chip" data-reciente="${d.texto}" title="${d.etiqueta}">${d.texto}</button><button type="button" class="reciente-x" data-quitar="${d.texto}" aria-label="Quitar ${d.texto} de recientes">✕</button></span>`)}` : '';
  el.querySelectorAll('[data-reciente]').forEach((b) => b.addEventListener('click', () => {
    $('#route-to').value = b.dataset.reciente;
    $('#route-form').requestSubmit();
  }));
  el.querySelectorAll('[data-quitar]').forEach((b) => b.addEventListener('click', () => { quitarReciente(b.dataset.quitar); renderRecientes(); }));
}

// Cada búsqueda de ruta o de track lleva su número: si llega tarde la respuesta de una anterior, se descarta
// (una ruta lenta pisaba el plan de un track abierto después; auditoría 22/12).
let rutaSeq = 0;

async function onRoute(e) {
  e.preventDefault();
  const mia = ++rutaSeq;
  const fromQ = $('#route-from').value.trim();
  const toQ = $('#route-to').value.trim();
  const btn = e.submitter ?? $('#route-form button[type=submit]');
  btn.disabled = true;
  $('#route-summary').innerHTML = html`<p class="muted">Calculando ruta…</p>`;
  $('#route-results').innerHTML = '';
  try {
    let from;
    if (fromQ) from = await geocodeFirst(fromQ);
    else if (state.center) from = state.center;
    else throw new Error('Indica el origen o pulsa 📍 para usar tu ubicación');
    const to = await geocodeFirst(toQ);
    const s = state.settings;
    const res = await api.route({ from, to, corridor: s.corridorKm, fuel: s.fuel, publicOnly: s.hideRestricted });
    if (mia !== rutaSeq) return;
    state.route = { ...res, fromLabel: (from.label ?? 'Origen').split(',')[0], toLabel: to.label.split(',')[0] };
    state.routeEditing = false; // ruta nueva: el formulario se pliega
    apuntarReciente(toQ, to.label.split(',').slice(0, 2).join(','));
    renderRecientes();
    state.progress = null;
    stopFollow({ render: false });
    renderTracks();
    renderRoute({ fit: true });
  } catch (err) {
    if (mia === rutaSeq) $('#route-summary').innerHTML = html`<p class="error">${err.message}</p>`;
  } finally {
    btn.disabled = false;
  }
}

// ---------------------------------------------------------------- mis rutas (GPX/KML)
function renderTracks() {
  const el = $('#tracks-list');
  if (!el) return;
  // «Mis rutas», plegada salvo que tengas rutas guardadas y no estés viendo ya una ruta (deja sitio al plan).
  const box = $('#tracks-box');
  if (box && !box.dataset.tocado) box.open = state.tracks.length > 0 && !state.route;
  const cur = state.route?.track;
  el.innerHTML = html`${state.tracks.map((t) => html`<li class="${cur?.id === t.id ? 'is-current' : ''}">
    <span class="track-name"><b>${t.name}</b> <span class="muted small">${km(t.distanceKm)}${t.loop ? ' · circular' : ''}</span></span>
    <span class="track-actions">
      <button type="button" class="btn small primary" data-track-open="${t.id}">⛽ Planificar</button>
      ${t.loop ? '' : html`<button type="button" class="btn small" data-track-rev="${t.id}" title="Recorrerla en sentido contrario">⇄</button>`}
      <button type="button" class="btn small" data-track-del="${t.id}" aria-label="Borrar ${t.name}">🗑</button>
    </span></li>`)}`;
  const byId = (id) => state.tracks.find((t) => t.id === id);
  el.querySelectorAll('[data-track-open]').forEach((b) => b.addEventListener('click', () => openTrack(byId(b.dataset.trackOpen))));
  el.querySelectorAll('[data-track-rev]').forEach((b) => b.addEventListener('click', () => openTrack(byId(b.dataset.trackRev), { reverse: !(cur?.id === b.dataset.trackRev && state.route?.reversed) })));
  el.querySelectorAll('[data-track-del]').forEach((b) => b.addEventListener('click', () => {
    const t = byId(b.dataset.trackDel);
    if (!t || !confirm(`¿Borrar la ruta «${t.name}» de este móvil?`)) return;
    state.tracks = state.tracks.filter((x) => x.id !== t.id);
    recordarBorrado(t.id, KEYS.tracksBorrados);
    saveTracks(state.tracks);
    renderTracks();
  }));
}

async function onTrackFile(e) {
  const file = e.target.files?.[0];
  e.target.value = ''; // para poder volver a elegir el mismo fichero
  if (!file) return;
  try {
    if (file.size > 30 * 1024 * 1024) throw new Error('El fichero es demasiado grande (más de 30 MB).');
    const t = parseTrack(await file.text(), file.name);
    // Si ya estaba (mismo nombre y distancia), se sustituye.
    const same = state.tracks.find((x) => x.name === t.name && Math.abs(x.distanceKm - t.distanceKm) < 0.5);
    const track = { id: same?.id ?? newId(), ...t, addedAt: new Date().toISOString() };
    state.tracks = [track, ...state.tracks.filter((x) => x.id !== track.id)].slice(0, 30);
    if (!saveTracks(state.tracks)) toast('No se pudo guardar la ruta en el móvil (¿sin espacio?), pero se planifica igual.');
    renderTracks();
    toast(`🏍️ Ruta «${track.name}» cargada: ${km(track.distanceKm)}`);
    await openTrack(track);
  } catch (err) {
    $('#route-summary').innerHTML = html`<p class="error">${err.message}</p>`;
  }
}

/** Busca las gasolineras del track y pinta el plan de repostaje. */
async function openTrack(t, { reverse = false } = {}) {
  if (!t) return;
  const mia = ++rutaSeq;
  const s = state.settings;
  $('#route-summary').innerHTML = html`<p class="muted">Buscando gasolineras en «${t.name}»…</p>`;
  $('#route-results').innerHTML = '';
  try {
    const points = reverse ? t.points.slice().reverse() : t.points;
    const res = await api.track({ points, corridor: s.corridorKm, fuel: s.fuel, publicOnly: s.hideRestricted });
    if (mia !== rutaSeq) return;
    state.route = { ...res, fromLabel: `${t.name}${reverse ? ' (al revés)' : ''}`, toLabel: null, track: t, reversed: reverse };
    state.routeEditing = false; // ruta nueva: el formulario se pliega
    state.planFromStart = false;
    state.progress = null;
    stopFollow({ render: false });
    renderTracks();
    renderRoute({ fit: true });
  } catch (err) {
    if (mia === rutaSeq) $('#route-summary').innerHTML = html`<p class="error">${err.message}</p>`;
  }
}

/**
 * Tras registrar un repostaje: si fue en una gasolinera de la ruta abierta, el
 * plan sale de ahí con el depósito lleno y se dice dónde toca el siguiente.
 */
function afterRefuel(entry) {
  if (!state.route || !entry.stationId) return;
  state.planFromStart = false;
  renderRoute({ fit: false });
  const plan = state.plan;
  if (plan?.start?.entryId !== entry.id) return;
  const next = plan.stops[0];
  if (!plan.ok) toast('⚠️ Desde aquí no llegas al final de la ruta: mira el plan de repostaje.', 6000);
  else if (next) toast(`⛽ Próximo llenado: km ${Math.round(next.km)} en ${next.r.station.brand} (${eurL(next.price)}), llegarás con ~${String(next.arriveL).replace('.', ',')} L.`, 7000);
  else toast(`✅ Con este depósito acabas la ruta (te sobran ~${String(plan.endLitres).replace('.', ',')} L).`, 6000);
}

// ---------------------------------------------------------------- «¿Has repostado en …?»
let fichaAbierta = null;
/** La gasolinera de un enlace «Cómo llegar», esté en la ficha, la lista o la ruta. */
function estacionPorId(id) {
  if (fichaAbierta?.id === id) return fichaAbierta;
  for (const r of [...state.computed.nearby, ...state.computed.route]) if (r.station.id === id) return r.station;
  return state.nearby?.stations?.find((x) => x.id === id) ?? null;
}
document.addEventListener('click', (e) => {
  const a = e.target.closest?.('a[data-ir]');
  if (!a) return;
  const st = estacionPorId(a.dataset.ir);
  if (st) apuntarIda(localStorage, st);
}, true);

function preguntarVuelta() {
  const box = $('#vuelta');
  const ida = leerIda(localStorage);
  if (caducada(ida)) olvidarIda(localStorage);
  const st = aPreguntar(ida, state.log);
  if (!st) { box.hidden = true; return; }
  // Lo normal es volver con la ficha abierta (de ahí salió «Cómo llegar»): se cierra para preguntar.
  // Con otra ventana abierta (repostaje, carnet…) se pregunta la próxima vez.
  const abiertas = [...document.querySelectorAll('dialog[open]')];
  if (abiertas.some((d) => d.id !== 'detail')) { box.hidden = true; return; }
  abiertas.forEach((d) => d.close());
  box.innerHTML = html`<p>⛽ ¿Has repostado en <b>${brandWord(st.brand)}</b> <span class="muted">(${(st.address ?? '').slice(0, 40)})</span>?</p>
    <div class="vuelta-botones">
      <button type="button" class="btn small" data-vuelta="no">No</button>
      <button type="button" class="btn small primary" data-vuelta="si">Apuntar repostaje</button>
    </div>`;
  box.hidden = false;
  box.querySelectorAll('[data-vuelta]').forEach((b) => b.addEventListener('click', () => {
    olvidarIda(localStorage);
    box.hidden = true;
    if (b.dataset.vuelta === 'si') openRefuel(ctx, st);
  }));
}

// ---------------------------------------------------------------- ficha
async function openDetailById(id) {
  try {
    const { station } = await api.station(id);
    openDetail(station);
  } catch (err) {
    toast(err.message);
  }
}

function openDetail(st) {
  fichaAbierta = st;
  const dlg = $('#detail');
  const s = state.settings;
  const draw = () => {
    dlg.innerHTML = detailHtml(st, {
      settings: s, official: state.official, favorite: isFavorite(state.favorites, st.id), fecha: state.nearby?.fecha ?? state.status?.fecha,
      note: state.notes[st.id], capLeft: capLeftToday(), areaAvg: state.areaAvg,
    });
    dlg.querySelectorAll('[data-action]').forEach((b) => b.addEventListener('click', () => onAction(b.dataset.action)));
    dlg.querySelector('#station-note')?.addEventListener('change', (e) => {
      const text = e.target.value.trim();
      state.notes = { ...state.notes, [st.id]: { ...(state.notes[st.id] ?? {}), note: text, date: todayISO() } };
      saveNotes(state.notes);
      toast('Nota guardada');
      recompute();
    });
    loadHistory();
  };
  const onAction = async (action) => {
    if (action === 'fav') {
      state.favorites = toggleFavorite(state.favorites, st);
      toast(isFavorite(state.favorites, st.id) ? 'Añadida a favoritas ★' : 'Quitada de favoritas');
      draw();
      recompute();
    } else if (action.startsWith('mark-')) {
      const v = { 'mark-in': 'in', 'mark-out': 'out', 'mark-clear': null }[action];
      if (v) s.overrides[st.id] = v;
      else delete s.overrides[st.id];
      persist();
      draw();
      recompute();
    } else if (action === 'verdict-ok' || action === 'verdict-ko') {
      setVerdict(st, action === 'verdict-ok' ? 'ok' : 'ko');
      draw();
    } else if (action === 'hide-brand') {
      const id = brandId(st.brand);
      s.hiddenBrands = [...new Set([...(s.hiddenBrands ?? []), id])];
      persist();
      dlg.close();
      recompute();
      toast(`🙈 Ya no verás ${brandWord(st.brand)}. Puedes volver a verla en Ajustes → Filtros`);
    } else if (action === 'card') {
      dlg.close();
      openCard(ctx);
    } else if (action === 'refuel') {
      dlg.close();
      openRefuel(ctx, st);
    } else if (action === 'share') {
      const text = `${st.brand} · ${st.address}, ${st.locality}: ${fuelLabel(claveDePrecio(st.prices, s.fuel) ?? s.fuel)} a ${eurL(precioDe(st.prices, s.fuel))}`;
      const url = `https://www.google.com/maps/search/?api=1&query=${st.lat},${st.lon}`;
      try {
        if (navigator.share) await navigator.share({ title: st.brand, text, url });
        else { await navigator.clipboard.writeText(`${text} ${url}`); toast('Copiado al portapapeles'); }
      } catch { /* cancelado */ }
    }
  };
  let historyToken = 0;
  const loadHistory = async () => {
    const token = ++historyToken;
    const box = dlg.querySelector('#history-chart');
    // Dos fuentes: el servidor (del Ministerio, hasta 30 días, si responde) y nuestra copia de 14 días en GitHub,
    // que llega antes y no depende del Ministerio. Se pinta con lo primero que llegue y se completa con lo otro.
    let servidor = [], github = [], fallos = 0, error = null;
    const pintar = () => {
      if (token !== historyToken || !box.isConnected) return;
      const clave = claveDePrecio(st.prices, s.fuel) ?? s.fuel; // con «gasolina», la de hoy (95 o 98) en toda la serie
      const pts = juntarSeries(servidor, github).map((p) => ({ date: p.date, value: p.prices[clave] ?? null }));
      const c = cambioSemana(pts);
      box.innerHTML = lineChart(pts, { label: `Histórico de ${fuelLabel(clave)}` }) + (c
        ? html`<p class="small ${c.delta < -0.0005 ? 'ok-text' : c.delta > 0.0005 ? 'warn' : 'muted'}">${Math.abs(c.delta) < 0.0005
          ? `Lleva ${c.dias} ${c.dias === 1 ? 'día' : 'días'} al mismo precio.`
          : `${c.delta < 0 ? 'Ha bajado' : 'Ha subido'} ${(Math.abs(c.delta) * 100).toLocaleString('es-ES', { maximumFractionDigits: 1 })} cts en ${c.dias === 1 ? 'un día' : `${c.dias} días`}.`}</p>`.value
        : '');
    };
    const fin = (err) => {
      if (err) { fallos++; error = err; }
      if (fallos === 2 && box.isConnected && token === historyToken) box.innerHTML = html`<p class="muted small">Histórico no disponible (${error.message}).</p>`;
    };
    const pedidos = [api.history(st.id, 30).then(({ series }) => { servidor = series ?? []; pintar(); }, fin)];
    if (COPIA_GITHUB && Number.isFinite(st.lat)) pedidos.push(historialDeGitHub(st).then((serie) => { github = serie; pintar(); }, fin));
    else fallos++;
    await Promise.all(pedidos);
  };
  draw();
  if (!dlg.open) dlg.showModal();
}

// ---------------------------------------------------------------- pestañas
let atras = null; // botón «atrás»: ver atras.js
const SIN_MAPA = new Set(['favorites', 'log', 'settings']);
function selectTab(tab) {
  avisos.quitarPista();
  const prev = state.tab;
  state.tab = tab;
  atras?.alCambiarPestana(tab);
  // En el móvil, Favoritas, Repostajes y Ajustes no llevan buscador ni mapa (ver app.css):
  // se empieza arriba y, al volver a Cerca o Ruta, el mapa recoloca su tamaño.
  document.body.dataset.tab = tab;
  if (SIN_MAPA.has(tab) && !SIN_MAPA.has(prev ?? 'results')) window.scrollTo(0, 0);
  if (!SIN_MAPA.has(tab) && SIN_MAPA.has(prev ?? 'results')) map.invalidate();
  document.querySelectorAll('.tabs [role=tab]').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.tab === tab)));
  document.querySelectorAll('section.tab').forEach((sec) => { sec.hidden = sec.dataset.tab !== tab; });
  const franja = $('#best-strip');
  if (franja) franja.hidden = tab !== 'results' || !franja.innerHTML;
  if (tab === 'route') {
    if (state.route) {
      map.showResults(state.computed.route, state.routeSummary ?? summarize(state.computed.route), { fit: false });
      map.showRoute(state.route.route.polyline);
    }
  } else {
    map.clearRoute();
    if (state.nearby) {
      map.showResults(state.computed.nearby, summarize(state.computed.nearby), {
        center: state.nearby.center, radiusKm: state.nearby.radiusKm, fit: tab === 'results' || prev === 'route',
      });
    }
  }
  refreshTab(tab);
}

function refreshTab(tab) {
  if (tab !== state.tab) return;
  if (tab === 'favorites') renderFavorites(ctx);
  else if (tab === 'log') renderLog(ctx);
  else if (tab === 'settings') {
    renderSettings(ctx);
    refreshStatus();
  }
}

// ---------------------------------------------------------------- controles
function fillFuelSelect(fuels) {
  const sel = $('#fuel');
  const list = carburantesParaElegir(state.settings.fuel);
  sel.innerHTML = html`${list.map((f) => html`<option value="${f.key}">${f.label}</option>`)}`;
  if (!list.some((f) => f.key === state.settings.fuel)) state.settings.fuel = list[0].key;
}

function fillVehicleSelect() {
  const s = state.settings;
  $('#vehicle').innerHTML = html`${s.vehicles.map((v) => html`<option value="${v.id}">${v.icon} ${v.name} · ${v.litres} L</option>`)}`;
  $('#vehicle').value = s.vehicleId;
  $('#vehicle-chip').hidden = s.vehicles.length < 2;
}

function syncControls() {
  const s = state.settings;
  fillVehicleSelect();
  const company = isCompany(s);
  document.querySelectorAll('.mode-switch [data-mode]').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.mode === (s.mode ?? 'personal'))));
  document.body.classList.toggle('mode-company', company);
  $('#sort').innerHTML = html`${Object.entries(company ? COMPANY_SORTS : SORTS).map(([k, v]) => html`<option value="${k}">${v}</option>`)}`;
  $('#route-sort').innerHTML = html`${Object.entries(routeSorts(s)).map(([k, v]) => html`<option value="${k}">${v}</option>`)}`;
  $('#fuel').value = s.fuel;
  $('#radius').value = String(s.radiusKm);
  $('#sort').value = s[sortKey(s)];
  $('#only-mapfre').checked = s.onlyMapfre;
  $('#official-filter').value = s.officialFilter ?? 'all';
  $('#open-now').checked = s.openNow;
  $('#route-corridor').value = String(s.corridorKm);
  $('#route-sort').value = s[routeSortKey(s)];
  pintarResumenFiltros();
}

/** Línea de filtros plegados (solo se ve en el móvil). */
function pintarResumenFiltros() {
  const btn = $('#filtros-btn');
  if (!btn) return;
  const r = resumenFiltros(leerFiltros());
  btn.querySelector('.filtros-txt').textContent = `⛽ ${r.texto}`;
  const n = btn.querySelector('.filtros-n');
  n.hidden = !r.extras;
  n.textContent = `+${r.extras}`;
  btn.title = r.titulo;
  // Sin aria-label: el lector lee lo mismo que se ve («⛽ Diésel · 10 km… Filtros») y aria-expanded dice si está abierto.
}

function bindControls() {
  $('#official-filter').innerHTML = html`${Object.entries(OFFICIAL_FILTERS).map(([k, v]) => html`<option value="${k}">${v}</option>`)}`;
  $('#search-form').addEventListener('submit', onSearch);
  $('#filtros-btn').addEventListener('click', () => {
    const abierto = $('.controls').classList.toggle('filtros-abiertos');
    $('#filtros-btn').setAttribute('aria-expanded', String(abierto));
    pintarResumenFiltros();
  });
  $('.controls').addEventListener('change', pintarResumenFiltros);
  $('#locate').addEventListener('click', () => { selectTab('results'); locate(); });
  $('#route-form').addEventListener('submit', onRoute);
  renderRecientes();
  $('#track-file').addEventListener('change', onTrackFile);
  // Si la abres o la cierras tú, se queda como la dejes.
  $('#tracks-box > summary')?.addEventListener('click', () => { $('#tracks-box').dataset.tocado = '1'; });
  renderTracks();
  const s = () => state.settings;
  const refetch = () => {
    persist();
    loadNearby({ fit: true });
    if (state.route?.track) {
      // Un track propio se vuelve a pedir solo, con el nuevo carburante.
      openTrack(state.route.track, { reverse: state.route.reversed });
    } else if (state.route) {
      // La ruta se filtró en el servidor por carburante: hay que repetirla.
      stopFollow({ render: false });
      state.route = null;
      plegarFormRuta();
      map.clearRoute();
      $('#route-summary').innerHTML = html`<p class="muted small">Vuelve a buscar la ruta con el nuevo carburante.</p>`;
      $('#route-results').innerHTML = '';
    }
  };
  $('#fuel').addEventListener('change', (e) => { s().fuel = e.target.value; syncActiveVehicle(s()); fillVehicleSelect(); refetch(); });
  $('#vehicle').addEventListener('change', (e) => {
    const before = s().fuel;
    selectVehicle(s(), e.target.value); // y lo recuerda para el modo actual
    syncControls();
    if (s().fuel !== before) refetch();
    else { persist(); recompute(); }
    toast(`Vehículo: ${$('#vehicle').selectedOptions[0]?.textContent ?? ''}`);
  });
  $('#radius').addEventListener('change', (e) => { s().radiusKm = Number(e.target.value); persist(); loadNearby({ fit: true }); });
  document.querySelectorAll('.mode-switch [data-mode]').forEach((b) => b.addEventListener('click', () => {
    if ((s().mode ?? 'personal') === b.dataset.mode) return;
    const before = s().fuel;
    switchMode(s(), b.dataset.mode);
    syncControls();
    if (s().fuel !== before) refetch();
    else { persist(); recompute(); }
    refreshTab('log');
    toast(`${MODES[s().mode].icon} ${MODES[s().mode].long}: ${MODES[s().mode].hint}`);
  }));
  $('#sort').addEventListener('change', (e) => { s()[sortKey(s())] = e.target.value; persist(); recompute(); });
  $('#only-mapfre').addEventListener('change', (e) => { s().onlyMapfre = e.target.checked; persist(); recompute(); });
  $('#official-filter').addEventListener('change', (e) => { s().officialFilter = e.target.value; persist(); recompute(); });
  $('#open-now').addEventListener('change', (e) => { s().openNow = e.target.checked; persist(); recompute(); });
  $('#route-corridor').addEventListener('change', (e) => { s().corridorKm = Number(e.target.value); persist(); });
  $('#route-sort').addEventListener('change', (e) => { s()[routeSortKey(s())] = e.target.value; persist(); if (state.route) renderRoute({ fit: false }); });
  document.querySelectorAll('.tabs [role=tab]').forEach((b) => b.addEventListener('click', () => selectTab(b.dataset.tab)));
  $('#log-add').addEventListener('click', () => openRefuel(ctx, null));
  $('#open-card').addEventListener('click', () => openCard(ctx));
  $('#sync').addEventListener('click', syncNow);
  $('#log-export').addEventListener('click', () => {
    if (!state.log.length) return toast('No hay repostajes que exportar');
    exportLogCsv(state);
  });
  document.addEventListener('click', (e) => {
    if (!$('#suggestions').contains(e.target) && e.target !== $('#q')) $('#suggestions').hidden = true;
  });
  // Cerrar los diálogos al pulsar fuera.
  for (const dlg of document.querySelectorAll('dialog')) {
    dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
  }
  window.addEventListener('resize', () => map.invalidate());
}

// ---------------------------------------------------------------- arranque
const map = createMap($('#map'), {
  onSelect: (r) => openDetail(r.station),
  onHover: hoverRow,
  // Doble clic en el mapa (ordenador), en la pestaña Cerca: se busca desde ese punto. En la de Ruta no hace nada.
  onPick: (lat, lon) => {
    if (state.tab !== 'results') return;
    toast('Buscando desde el punto elegido');
    setCenter(lat, lon, 'Punto elegido en el mapa');
  },
});

// «/» lleva al buscador (como en muchas webs), si no estás escribiendo ya.
document.addEventListener('keydown', (e) => {
  if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey) return;
  const t = e.target;
  if (t.closest?.('input, textarea, select, [contenteditable], dialog[open]')) return;
  e.preventDefault();
  selectTab('results');
  $('#q').focus();
  $('#q').select();
});

const ctx = {
  state, api, toast, persist, recompute, renderBoost, refreshTab, openDetailById, syncControls, afterRefuel,
  setOfficial: () => { setOfficial(); recompute(); },
  setVerdict: (st, v) => setVerdict(st, v),
  selectTab: (t) => selectTab(t),
  capLeftToday,
  reload: () => { persist(); loadNearby({ fit: false }); },
  refetch: () => { syncControls(); persist(); loadNearby({ fit: false }); },
};

/**
 * La lista del mapa oficial enviada con el marcador «Enviar a Tréboles»
 * (shared/capturar.js): se recoge del servidor con su código de un solo uso y
 * se empareja como una importación, en Ajustes, para revisarla y guardarla.
 */
function importFromMap(code) {
  selectTab('settings');
  if (!code) {
    toast('Abre la app con el botón «Enviar a Tréboles» del mapa oficial (Ajustes → Actualizar la lista)', 8000);
    return;
  }
  importEntries(ctx, api.capture(code));
}

async function init() {
  // Sincronización con otros dispositivos (si hay código): al llegar cambios de otro, se recarga con ellos.
  iniciarSync({
    onTraer: ({ recargar = true } = {}) => {
      if (!recargar) return toast('🔄 Han llegado datos de tu otro dispositivo: se verán al volver a abrir la app', 4000);
      toast('🔄 Datos traídos de tu otro dispositivo', 2000);
      setTimeout(() => location.reload(), 900);
    },
    onEstado: pintarEstadoSync,
  });
  // Accesos directos del icono de la app (?accion=carnet|cerca|repostaje|ruta).
  const params = new URLSearchParams(location.search);
  const accion = params.get('accion');
  if (accion) history.replaceState(null, '', location.pathname);
  atras = iniciarAtras({ dialogs: ['detail', 'refuel', 'card', 'bienvenida'].map((id) => $(`#${id}`)), volverACerca: () => selectTab('results') });
  bindControls();
  if (accion === 'importar-mapa') importFromMap(params.get('captura'));
  // El carnet se abre al momento, sin esperar a los precios.
  if (accion === 'carnet') openCard(ctx);
  // La primera vez, la presentación de la app (no si se entra por un acceso directo).
  if (!accion && debeMostrar(localStorage)) abrirBienvenida();
  setupInstallBanner({
    el: $('#install-banner'),
    dismissed: () => !!state.settings.installDismissed,
    onDismiss: () => { state.settings.installDismissed = true; persist(); },
    toast,
  });
  onInstallChange(() => refreshTab('settings'));
  fillFuelSelect(FUELS);
  syncControls();
  renderBoost();

  setOfficial();
  // Lista de adheridas empaquetada con la app: sale de la caché del service
  // worker, así que está al instante y sin conexión aunque el servidor duerma.
  try {
    state.serverOfficial = await api.adheridasLocal();
    setOfficial();
  } catch {
    /* primera visita sin conexión: se usan las reglas por marca */
  }
  // Y en segundo plano, la publicada más reciente (sin bloquear el arranque).
  api.adheridas()
    .then((o) => { state.serverOfficial = o; ctx.setOfficial(); })
    .catch(() => { /* sin conexión: se queda la empaquetada */ });
  // Render gratuito se duerme: el primer arranque puede tardar casi un minuto.
  let slowShown = false;
  const slow = setTimeout(() => {
    slowShown = true;
    toast('Conectando con el servidor… la primera vez puede tardar hasta 1 minuto', 60000);
  }, 2500);
  try {
    state.status = await api.status();
    clearTimeout(slow);
    if (slowShown) toast('Conectado ✓', 1500);
    renderFreshness();
    $('#demo-banner').hidden = !state.status.demo;
    const fuels = await api.fuels();
    if (fuels.length) { fillFuelSelect(fuels); syncControls(); }
  } catch {
    clearTimeout(slow);
    toast('No se pudo conectar con el servidor');
  }


  const last = state.settings.lastLocation;
  if (accion === 'cerca' && (await locate())) {
    /* ya buscado alrededor de tu posición */
  } else if (last) {
    await setCenter(last.lat, last.lon, last.label, { gps: isHere(last) });
    refreshHere(last);
  }
  else if (!(await locate({ silent: true }))) {
    await setCenter(DEFAULT_CENTER.lat, DEFAULT_CENTER.lon, DEFAULT_CENTER.label);
    toast('Escribe una dirección o pulsa 📍 para buscar cerca de ti', 5000, { pista: true });
  }
  if (accion === 'repostaje') openRefuel(ctx, null);
  if (accion === 'ruta') selectTab('route');
  if (accion === 'favoritas') selectTab('favorites'); // al tocar un aviso de precio
  checkAlerts(ctx);
  preguntarVuelta();
}

init();
setInterval(renderFreshness, 60_000); // «hace X min» se mantiene al día
setInterval(checkLive, 2 * 60_000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) { checkLive(); keepAwake(); preguntarVuelta(); } });

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  const hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register('/sw.js').catch(() => {});
  // Cuando se publica una versión nueva, se avisa para recargar.
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController) return;
    const b = $('#update-banner');
    b.hidden = false;
    b.querySelector('button').addEventListener('click', () => location.reload(), { once: true });
  });
}
