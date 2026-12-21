// Filtros plegados en el móvil: una sola línea con lo elegido
// («⛽ Diésel · 10 km · Mejor para ti») que abre el resto al tocarla.

/** Texto de la línea plegada y cuántos filtros más hay activos. */
export function resumenFiltros({ fuel, radio, orden, extras = [] } = {}) {
  const partes = [fuel, radio, orden].map((x) => String(x ?? '').trim()).filter(Boolean);
  const activos = extras.map((x) => String(x ?? '').trim()).filter(Boolean);
  return {
    texto: partes.join(' · '),
    extras: activos.length,
    titulo: [...partes, ...activos].join(', '),
  };
}

/** Lee lo elegido de los controles de la página (el texto de cada opción). */
export function leerFiltros(doc = document) {
  const txt = (id) => { const el = doc.getElementById(id); return el?.selectedOptions?.[0]?.textContent ?? ''; };
  const extras = [];
  if (doc.getElementById('only-mapfre')?.checked) extras.push('Solo Club MAPFRE');
  if (doc.getElementById('open-now')?.checked) extras.push('Abiertas ahora');
  const oficial = doc.getElementById('official-filter');
  if (oficial && oficial.value && oficial.value !== 'all') extras.push(txt('official-filter'));
  return { fuel: txt('fuel'), radio: txt('radius'), orden: txt('sort'), extras };
}
