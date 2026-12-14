// Ajustes → «Sincronizar con otros dispositivos»: el mismo código en el móvil y en el PC y los datos van y vienen solos.

import { html } from '../format.js';
import { estadoSync, crearCodigo, vincular, desvincular, sincronizarAhora, enlaceDe } from '../sync.js';

function cuando(iso) {
  if (!iso) return 'todavía no';
  const min = Math.round((Date.now() - Date.parse(iso)) / 60000);
  if (min < 1) return 'hace un momento';
  if (min < 60) return `hace ${min} min`;
  return new Date(iso).toLocaleString('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}

export function syncSectionHtml() {
  const e = estadoSync();
  if (!e.codigo) {
    return html`
    <h3 id="sync-titulo">Sincronizar con otros dispositivos</h3>
    <p class="small muted">Usa los mismos datos en el móvil y en el PC (favoritas, repostajes, vehículos, ajustes, lista importada y tus notas) sin registrarte: con un código. Va cifrado: sin el código nadie puede leerlo. El carnet se queda solo en cada dispositivo.</p>
    <div class="row wrap">
      <button type="button" class="btn primary" id="sync-crear">🔗 Crear código</button>
    </div>
    <p class="small muted">¿Ya tienes un código de otro dispositivo? Escríbelo aquí (o abre en este dispositivo el enlace que copiaste en el otro):</p>
    <div class="row wrap">
      <input id="sync-codigo" class="sync-code-input" placeholder="XXXX-XXXX-XXXX-XXXX" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="24" aria-label="Código de sincronización">
      <button type="button" class="btn" id="sync-vincular">Usar este código</button>
    </div>`;
  }
  return html`
    <h3 id="sync-titulo">Sincronizar con otros dispositivos</h3>
    <p class="small">Tu código: <b class="sync-code">${e.codigo}</b></p>
    <p class="small muted">En el otro dispositivo, abre el enlace o escribe el código en Ajustes. Guárdalo en sitio seguro: quien lo tenga ve y cambia tus datos de la app.</p>
    <div class="row wrap">
      <button type="button" class="btn" id="sync-copiar">📋 Copiar enlace</button>
      <button type="button" class="btn" id="sync-ahora">🔄 Sincronizar ahora</button>
      <button type="button" class="btn small" id="sync-quitar">Dejar de sincronizar aquí</button>
    </div>
    <p class="small ${e.error ? 'warn' : 'muted'}" id="sync-estado">${textoEstado(e)}</p>`;
}

const textoEstado = (e) => (e.enMarcha ? 'Sincronizando…' : e.error ? `⚠️ ${e.error}` : `✓ Sincronizado ${cuando(e.ultima)}`);

/** Solo la línea de estado (sin repintar Ajustes, que borraría lo que se esté escribiendo en otro campo). */
export function pintarEstadoSync() {
  const el = document.getElementById('sync-estado');
  if (!el) return;
  const e = estadoSync();
  el.textContent = textoEstado(e);
  el.className = `small ${e.error ? 'warn' : 'muted'}`;
}

export function bindSync(root, ctx, rerender) {
  root.querySelector('#sync-crear')?.addEventListener('click', () => {
    const codigo = crearCodigo();
    ctx.toast(`Código creado: ${codigo}. Ábrelo en el otro dispositivo con «Copiar enlace».`, 6000);
    rerender();
  });
  const usar = () => {
    const campo = root.querySelector('#sync-codigo');
    const texto = campo?.value ?? '';
    if (!texto.trim()) { campo?.focus(); return; }
    if (!confirm('¿Usar este código? Se traerán los datos guardados con él (favoritas, repostajes, vehículos, ajustes…) y sustituirán a los de este dispositivo.')) return;
    const codigo = vincular(texto);
    if (!codigo) {
      ctx.toast('Ese código no es válido: son 16 letras y números, como XXXX-XXXX-XXXX-XXXX', 5000);
      return;
    }
    ctx.toast('Trayendo tus datos…', 3000);
    rerender();
  };
  root.querySelector('#sync-vincular')?.addEventListener('click', usar);
  root.querySelector('#sync-codigo')?.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); usar(); } });
  root.querySelector('#sync-copiar')?.addEventListener('click', async () => {
    const enlace = enlaceDe(estadoSync().codigo);
    try {
      if (navigator.share && matchMedia('(pointer: coarse)').matches) {
        await navigator.share({ title: 'Repostar con Tréboles: sincronizar', url: enlace });
        return;
      }
      await navigator.clipboard.writeText(enlace);
      ctx.toast('Enlace copiado. Ábrelo en el otro dispositivo.', 4000);
    } catch (err) {
      if (err?.name !== 'AbortError') prompt('Copia este enlace y ábrelo en el otro dispositivo:', enlace);
    }
  });
  root.querySelector('#sync-ahora')?.addEventListener('click', async () => {
    const p = sincronizarAhora();
    pintarEstadoSync();
    await p;
    pintarEstadoSync();
  });
  root.querySelector('#sync-quitar')?.addEventListener('click', () => {
    if (!confirm('¿Dejar de sincronizar este dispositivo? Sus datos se quedan aquí tal cual; los otros dispositivos siguen con el código.')) return;
    desvincular();
    rerender();
  });
}
