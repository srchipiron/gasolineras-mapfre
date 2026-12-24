// Pestaña "Favoritas": precios actuales y aviso de precio objetivo.

import { html, eurL, km, num2 } from '../format.js';
import { enrich, sortResults } from '/shared/ranking.js';
import { isCompany } from '/shared/modo.js';
import { haversineKm } from '/shared/geo.js';
import { fuelLabel } from '/shared/fuels.js';
import { saveFavorites, recordarBorrado, KEYS } from '../store.js';
import { brandTile, pumpPrice, companyPrice } from '../render.js';
import { textoObjetivo } from '/shared/objetivo.js';
import { soportado, guardarConfig, activar, desactivar, probar } from '../avisos.js';

// Avisos con la app cerrada: se activan en cada móvil (no se sincroniza).
export const AVISOS_KEY = 'gm.avisos.v1';
const avisosActivos = () => { try { return localStorage.getItem(AVISOS_KEY) === '1'; } catch { return false; } };
const recordarAvisos = (on) => { try { if (on) localStorage.setItem(AVISOS_KEY, '1'); else localStorage.removeItem(AVISOS_KEY); } catch { /* nada */ } };
const MOTIVOS = {
  'no-soportado': 'Este navegador no deja avisar con la app cerrada. Te avisamos al abrirla.',
  'sin-notificaciones': 'Sin permiso para notificaciones no se puede. Actívalo en los ajustes del navegador para esta web.',
  'sin-instalar': 'Hace falta tener la app instalada (Ajustes → Instalar la app) y usarla un poco: Android solo deja revisar en segundo plano a las apps instaladas.',
};

/** Guarda lo que revisará el service worker (si los avisos están activos en este móvil). */
function actualizarAvisos(ctx, byId) {
  if (!avisosActivos() || !soportado()) return;
  const { state } = ctx;
  guardarConfig({ favorites: state.favorites, byId, settings: state.settings, activo: true }).catch(() => {});
}

function pintarAvisos(ctx, byId) {
  const box = document.getElementById('avisos-fondo');
  if (!box) return;
  const conObjetivo = ctx.state.favorites.some((f) => f.target != null);
  if (!soportado()) {
    box.innerHTML = html`<p class="small muted">🔔 Los avisos de precio salen al abrir la app. (Con la app cerrada solo se puede en Android, con la app instalada.)</p>`;
    return;
  }
  const on = avisosActivos();
  box.innerHTML = on
    ? html`<div class="avisos-card on"><p><b>🔔 Avisos con la app cerrada: activados</b><br><span class="small">Cada pocas horas el móvil mira tus favoritas y te manda una notificación si alguna baja de tu precio.${conObjetivo ? '' : ' Pon un precio en «Avisar si baja de» para que tenga algo que vigilar.'}</span></p>
        <div class="row wrap"><button type="button" class="btn small" data-avisos="probar">Probar ahora</button><button type="button" class="btn small" data-avisos="off">Desactivar</button></div>
        <p class="small muted" id="avisos-estado" role="status"></p></div>`
    : html`<div class="avisos-card"><p><b>🔔 Avísame aunque no abra la app</b><br><span class="small">Una notificación cuando una favorita baje de tu precio. El móvil lo mira solo cada pocas horas (cuando Android le deja).</span></p>
        <button type="button" class="btn small primary" data-avisos="on">Activar avisos</button>
        <p class="small muted" id="avisos-estado" role="status"></p></div>`;
  const estado = (t) => { const el = box.querySelector('#avisos-estado'); if (el) el.textContent = t; };
  box.querySelector('[data-avisos="on"]')?.addEventListener('click', async () => {
    const r = await activar().catch((e) => e.message);
    if (r !== 'ok') { estado(MOTIVOS[r] ?? `No se pudo: ${r}`); return; }
    recordarAvisos(true);
    actualizarAvisos(ctx, byId);
    ctx.toast('🔔 Avisos activados');
    pintarAvisos(ctx, byId);
  });
  box.querySelector('[data-avisos="off"]')?.addEventListener('click', async () => {
    await desactivar();
    recordarAvisos(false);
    await guardarConfig({ favorites: [], byId: new Map(), settings: ctx.state.settings, activo: false }).catch(() => {});
    pintarAvisos(ctx, byId);
  });
  box.querySelector('[data-avisos="probar"]')?.addEventListener('click', async () => {
    if (Notification.permission !== 'granted' && (await Notification.requestPermission()) !== 'granted') {
      estado(MOTIVOS['sin-notificaciones']);
      return;
    }
    estado('Mirando los precios…');
    try {
      await guardarConfig({ favorites: ctx.state.favorites, byId, settings: ctx.state.settings, activo: true });
      const n = await probar();
      estado(n ? `Listo: ${n} ${n === 1 ? 'aviso' : 'avisos'} enviados.` : 'Funciona. Ahora mismo ninguna favorita está por debajo de tu precio (o ya te avisó a ese precio).');
    } catch (e) {
      estado(/permission/i.test(e.message) ? MOTIVOS['sin-notificaciones'] : e.message);
    }
  });
}

// Precios de las favoritas: se reutilizan unos minutos para no pedirlos en cada repintado.
let cache = { key: null, stations: null, at: 0 };

async function favoriteStations(ctx) {
  const ids = ctx.state.favorites.map((f) => f.id);
  const key = `${ids.join(',')}|${ctx.state.status?.fetchedAt ?? ''}`;
  if (cache.key !== key || Date.now() - cache.at > 5 * 60 * 1000) {
    const { stations } = await ctx.api.byIds(ids);
    cache = { key, stations, at: Date.now() };
  }
  return cache.stations;
}

async function currentResults(ctx) {
  const { state } = ctx;
  const s = state.settings;
  if (!state.favorites.length) return new Map();
  const stations = await favoriteStations(ctx);
  const c = state.center;
  const withDist = stations.map((st) => ({
    ...st,
    distanceKm: c ? haversineKm(c.lat, c.lon, st.lat, st.lon) : undefined,
  }));
  const results = enrich(withDist, {
    fuel: s.fuel, program: s.program, overrides: s.overrides, official: state.official, litres: s.litres, consumption: s.consumption,
    descuentos: s.descuentosMarca,
  });
  return new Map(results.map((r) => [r.station.id, r]));
}

/** Franja «Tus favoritas hoy» de la pantalla principal: las 3 más baratas. */
export async function renderFavStrip(ctx) {
  const el = document.getElementById('fav-strip');
  if (!el) return;
  const { state } = ctx;
  if (!state.favorites.length) {
    el.innerHTML = '';
    return;
  }
  let byId;
  try {
    byId = await currentResults(ctx);
  } catch {
    el.innerHTML = '';
    return;
  }
  const targets = new Map(state.favorites.map((f) => [f.id, f.target]));
  // Como «Te aconsejo»: en «Mejor precio», la que menos te cuesta; en
  // «Más tréboles», la que más tréboles te da.
  const company = isCompany(state.settings);
  const top = sortResults([...byId.values()], company ? 'treboles' : 'total').slice(0, 3);
  if (!top.length) {
    el.innerHTML = '';
    return;
  }
  el.innerHTML = html`
  <div class="fav-strip">
    <div class="fav-strip-head"><b>⭐ Tus favoritas hoy</b> <span class="muted small">${fuelLabel(state.settings.fuel)}</span><button type="button" class="link" data-goto-favs>Ver todas →</button></div>
    <ol>
      ${top.map((r) => {
        const t = targets.get(r.station.id);
        const hit = t != null && r.effective <= t;
        return html`
      <li><button type="button" class="fav-row ${hit ? 'hit' : ''}" data-open="${r.station.id}">
        <span class="fav-name">${brandTile(r.station.brand, 'xs')}${r.mapfre ? '🍀 ' : ''}<b>${r.station.brand}</b> · ${r.station.locality}${r.station.distanceKm != null ? ` · ${km(r.station.distanceKm)}` : ''}${hit ? ' 🔔' : ''}</span>
        <span class="fav-price">${company && r.treboles > 0 ? `+${num2(r.treboles)} 🍀` : html`${eurL(r.price)}${!company && r.mapfre ? html` <small class="muted">🍀 ${eurL(r.effective)}</small>` : ''}`}</span>
      </button></li>`;
      })}
    </ol>
  </div>`;
  el.querySelectorAll('[data-open]').forEach((b) => b.addEventListener('click', () => ctx.openDetailById(b.dataset.open)));
  el.querySelector('[data-goto-favs]')?.addEventListener('click', () => ctx.selectTab('favorites'));
}

export async function renderFavorites(ctx) {
  const { state } = ctx;
  const list = document.getElementById('favorites');
  if (!state.favorites.length) {
    list.innerHTML = html`<li class="empty">No tienes gasolineras favoritas todavía.</li>`;
    return;
  }
  list.innerHTML = html`<li class="empty">Cargando precios…</li>`;
  let byId;
  try {
    byId = await currentResults(ctx);
  } catch (err) {
    list.innerHTML = html`<li class="empty">No se pudieron cargar los precios: ${err.message}</li>`;
    return;
  }
  const masTreboles = isCompany(state.settings);
  list.innerHTML = html`${state.favorites.map((f) => {
    const r = byId.get(f.id);
    const aviso = r ? textoObjetivo({ price: r.price, effective: r.effective, target: f.target }) : null;
    const hit = !!aviso;
    return html`
    <li class="result fav ${r?.mapfre ? 'is-mapfre' : ''} ${hit ? 'hit' : ''}" data-id="${f.id}">
      ${brandTile(f.brand, 'rank')}
      <div class="info" data-open="${f.id}" tabindex="0">
        <div class="title"><strong>${f.brand}</strong>
          ${r?.mapfre ? html`<span class="badge mapfre">🍀 ${r.percent} %</span>` : ''}
          ${hit ? html`<span class="badge ok">${aviso}</span>` : ''}
        </div>
        <div class="addr">${f.address} · ${f.locality}</div>
        <div class="meta">${r ? `${fuelLabel(state.settings.fuel)}${r.station.distanceKm != null ? ` · ${km(r.station.distanceKm)}` : ''}` : `Sin precio de ${fuelLabel(state.settings.fuel)}`}</div>
      </div>
      <div class="price">
        ${r ? (masTreboles ? companyPrice(r) : pumpPrice(r)) : html`<div class="eff">—</div>`}
        <label class="target">Avisar si baja de
          <input type="number" step="0.001" min="0" inputmode="decimal" data-target="${f.id}" value="${f.target ?? ''}" placeholder="1,450">
        </label>
        <button class="btn small" data-remove="${f.id}">Quitar</button>
      </div>
    </li>`;
  })}`;

  // Toda la tarjeta abre la ficha (como en la lista de «Cerca»), salvo el precio
  // objetivo y «Quitar».
  list.querySelectorAll('li.result.fav').forEach((li) => {
    const open = () => ctx.openDetailById(li.dataset.id);
    li.addEventListener('click', (e) => { if (!e.target.closest('input, label, button')) open(); });
    li.querySelector('[data-open]')?.addEventListener('keydown', (e) => e.key === 'Enter' && open());
  });
  pintarAvisos(ctx, byId);
  actualizarAvisos(ctx, byId);
  list.querySelectorAll('[data-target]').forEach((inp) =>
    inp.addEventListener('change', () => {
      const v = inp.value === '' ? null : Number(String(inp.value).replace(',', '.'));
      state.favorites = state.favorites.map((f) => (f.id === inp.dataset.target ? { ...f, target: Number.isFinite(v) ? v : null } : f));
      saveFavorites(state.favorites);
      renderFavorites(ctx);
      renderFavStrip(ctx); // la franja de «Cerca» enseña la 🔔 del nuevo objetivo
    }),
  );
  list.querySelectorAll('[data-remove]').forEach((b) =>
    b.addEventListener('click', () => {
      state.favorites = state.favorites.filter((f) => f.id !== b.dataset.remove);
      recordarBorrado(b.dataset.remove, KEYS.favBorrados);
      saveFavorites(state.favorites);
      renderFavorites(ctx);
      ctx.recompute();
    }),
  );
}

/** Al abrir la app: avisa de las favoritas que están por debajo de su objetivo. */
export async function checkAlerts(ctx) {
  const withTarget = ctx.state.favorites.filter((f) => f.target != null);
  if (!withTarget.length) return;
  try {
    const byId = await currentResults(ctx);
    actualizarAvisos(ctx, byId);
    const hits = withTarget
      .map((f) => ({ f, r: byId.get(f.id) }))
      .filter(({ f, r }) => r && r.effective <= f.target);
    if (hits.length) {
      // Siempre el precio del surtidor; con 🍀, lo que queda con tréboles si es por eso por lo que baja.
      ctx.toast(`🔔 ${hits.map(({ f, r }) => `${f.brand} ${f.locality}: ${eurL(r.price)}${r.mapfre && r.effective < r.price ? ` (🍀 ${eurL(r.effective)})` : ''}`).join(' · ')}`, 8000);
    }
  } catch {
    /* sin conexión: no pasa nada */
  }
}
