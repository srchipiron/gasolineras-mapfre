// Botón «atrás» del móvil (y del navegador): cierra la ventana abierta (ficha,
// repostaje, carnet) y, si no hay ninguna, vuelve a la pestaña «Cerca» en vez
// de salir de la app. Cada ventana abierta y cada pestaña que no es «Cerca»
// dejan una entrada en el historial; al cerrarlas con su botón, se quita.

let pila = []; // ids de las ventanas abiertas, de abajo arriba
let ignorar = 0; // «atrás» que hacemos nosotros al cerrar con el botón
let enOtraPestana = false; // hay una entrada en el historial por la pestaña
let pendiente = null; // «atrás» aplazado: si al cerrar una ventana se abre otra (ficha → repostaje), se reaprovecha la entrada

/**
 * @param {{ dialogs: HTMLDialogElement[], volverACerca: () => void, win?: Window }} opts
 * @returns {{ alCambiarPestana(tab: string): void }}
 */
export function iniciarAtras({ dialogs, volverACerca, win = window }) {
  const { history } = win;
  const atrasNuestro = () => { ignorar++; history.back(); };

  for (const dlg of dialogs) {
    let abierta = dlg.open;
    new win.MutationObserver(() => {
      if (dlg.open === abierta) return;
      abierta = dlg.open;
      if (abierta) {
        pila.push(dlg.id);
        if (pendiente) { win.clearTimeout(pendiente); pendiente = null; history.replaceState({ ventana: dlg.id }, ''); }
        else history.pushState({ ventana: dlg.id }, '');
      } else {
        const i = pila.lastIndexOf(dlg.id);
        if (i < 0) return; // ya la ha cerrado «atrás»
        pila.splice(i, 1);
        if (pendiente) win.clearTimeout(pendiente);
        pendiente = win.setTimeout(() => { pendiente = null; atrasNuestro(); }, 0);
      }
    }).observe(dlg, { attributes: true, attributeFilter: ['open'] });
  }

  win.addEventListener('popstate', () => {
    if (ignorar > 0) { ignorar--; return; }
    const id = pila.pop();
    if (id) { win.document.getElementById(id)?.close(); return; }
    if (enOtraPestana) { enOtraPestana = false; volverACerca(); }
  });

  return {
    alCambiarPestana(tab) {
      if (tab === 'results') {
        if (enOtraPestana && !pila.length) { enOtraPestana = false; atrasNuestro(); }
      } else if (!enOtraPestana && !pila.length) {
        enOtraPestana = true;
        history.pushState({ pestana: true }, '');
      }
    },
  };
}

/** Solo para los tests. */
export const _reiniciar = () => { pila = []; ignorar = 0; enOtraPestana = false; pendiente = null; };
