// Presentación de la app la primera vez que se abre: unas pocas pantallas que
// cuentan qué hace y cómo se usa. Se puede volver a ver desde Ajustes.
// Sin precios ni porcentajes escritos aquí: los de verdad salen en la app.

// v2: con las pantallas «¿Qué es un trébol?» y «¿Por qué compensa?» (vuelve a salir una vez a quien ya la vio).
export const BIENVENIDA_KEY = 'gm.bienvenida.v2';

export const PASOS = [
  {
    icono: '🍀',
    titulo: 'Te damos la bienvenida a Repostar con Tréboles',
    texto: 'Te dice en qué gasolinera te sale más barato llenar el depósito <b>contando los tréboles de Club MAPFRE</b>: el precio del surtidor menos lo que te devuelven en tréboles, y el desvío para llegar.',
    nota: 'App no oficial. Precios del Ministerio, cada 30 minutos.',
  },
  {
    icono: '🎁',
    titulo: '¿Qué es un trébol?',
    texto: 'Es el premio de <b>Club MAPFRE</b>, el programa de ventajas de MAPFRE para sus clientes. Cuando repostas en una gasolinera adherida y <b>enseñas tu carnet en caja</b>, te devuelven una parte de lo que pagas en tréboles. <b>Cada trébol es un euro de descuento</b> en tu seguro MAPFRE.',
    nota: 'Solo en gasolineras adheridas con personal en caja, y con un tope de compra al día y a la semana.',
  },
  {
    icono: '💡',
    titulo: '¿Por qué compensa?',
    texto: 'Porque es dinero que te ahorras: lo que pagas de seguro baja. Por eso una gasolinera un poco más cara puede salirte <b>más barata de verdad</b> si te da tréboles. Y al revés: a veces una sin tréboles gana. <b>La app hace esa cuenta por ti</b>, con tus litros y el desvío.',
    nota: 'Los días del mes en que dan más tréboles, la app te lo avisa arriba.',
  },
  {
    icono: '💶',
    titulo: 'Dos modos, arriba del todo',
    texto: '<b>💶 Mejor precio</b>: pagas tú, así que manda lo que te cuesta de verdad, con los tréboles ya descontados.<br><b>🍀 Más tréboles</b>: el carburante lo paga otro (por ejemplo, la empresa) y buscas la que más tréboles te da.',
    nota: 'Cada modo recuerda su vehículo y su orden.',
  },
  {
    icono: '📍',
    titulo: 'Cerca de ti',
    texto: 'Pulsa 📍 o escribe una calle. La tarjeta <b>«Te aconsejo»</b> te dice a cuál ir y por qué. Si la mejor no da tréboles, lo avisa. Debajo tienes el mapa y la lista; toca una gasolinera para ver su ficha y «Cómo llegar».',
    nota: 'La 🍀 marca las adheridas a Club MAPFRE (lista oficial, al día).',
  },
  {
    icono: '🧭',
    titulo: 'De viaje',
    texto: 'En <b>Ruta</b> pones el destino y te enseña las gasolineras del camino, dónde parar según lo que te queda en el depósito y el viaje entero en Google Maps con la parada incluida.',
    nota: 'Tus últimos destinos quedan a un toque.',
  },
  {
    icono: '⛽',
    titulo: 'Apunta lo que repostas',
    texto: 'En <b>Repostajes</b> ves los tréboles que llevas, lo que te queda del tope del día y de la semana, el consumo real del coche y <b>lo que llevas ganado</b> con la app. En la cabecera, 🪪 enseña tu carnet en caja.',
    nota: 'Todo se guarda en tu móvil. Si quieres, en Ajustes lo sincronizas con otro dispositivo.',
  },
  {
    icono: '✅',
    titulo: 'Listo',
    texto: 'Instálala en la pantalla de inicio para abrirla como una app más: funciona también sin cobertura, con los últimos precios que viste.',
    nota: 'Puedes volver a ver esta presentación en Ajustes.',
  },
];

/** ¿Toca enseñar la presentación? Solo la primera vez (o si se borró lo guardado). */
export function debeMostrar(storage) {
  try { return !storage.getItem(BIENVENIDA_KEY); } catch { return false; }
}

export function marcarVista(storage) {
  try { storage.setItem(BIENVENIDA_KEY, new Date().toISOString()); } catch { /* sin almacenamiento */ }
}

/** HTML de un paso (textos fijos de este fichero, sin datos del usuario). */
export function pasoHtml(i, total = PASOS.length) {
  const p = PASOS[i];
  const ultimo = i === total - 1;
  const puntos = PASOS.map((_, k) => `<span class="punto${k === i ? ' activo' : ''}" aria-hidden="true"></span>`).join('');
  return `
    <div class="bienvenida-paso">
      <div class="bienvenida-icono" aria-hidden="true">${p.icono}</div>
      <h2 id="bienvenida-titulo">${p.titulo}</h2>
      <p>${p.texto}</p>
      <p class="small muted">${p.nota}</p>
    </div>
    <div class="bienvenida-puntos" role="img" aria-label="Paso ${i + 1} de ${total}">${puntos}</div>
    <div class="bienvenida-botones">
      ${i > 0 ? '<button type="button" class="btn" data-bv="atras">Atrás</button>' : '<button type="button" class="btn" data-bv="saltar">Saltar</button>'}
      <button type="button" class="btn primary" data-bv="${ultimo ? 'fin' : 'siguiente'}">${ultimo ? 'Empezar' : 'Siguiente'}</button>
    </div>`;
}

/** Abre la presentación en el <dialog id="bienvenida">. */
export function abrirBienvenida({ dlg = document.getElementById('bienvenida'), storage = localStorage } = {}) {
  if (!dlg) return;
  let i = 0;
  const pintar = () => {
    dlg.innerHTML = pasoHtml(i);
    dlg.querySelector('[data-bv="siguiente"], [data-bv="fin"]')?.focus();
  };
  const cerrar = () => { marcarVista(storage); if (dlg.open) dlg.close(); };
  dlg.onclick = (e) => {
    const accion = e.target.closest?.('[data-bv]')?.dataset.bv;
    if (accion === 'siguiente') { i = Math.min(i + 1, PASOS.length - 1); pintar(); }
    else if (accion === 'atras') { i = Math.max(i - 1, 0); pintar(); }
    else if (accion === 'saltar' || accion === 'fin') cerrar();
  };
  // Cerrar con Esc o con «atrás» del móvil también cuenta como vista.
  dlg.onclose = () => marcarVista(storage);
  // Deslizar a los lados para pasar de pantalla.
  let x0 = null;
  dlg.ontouchstart = (e) => { x0 = e.touches[0].clientX; };
  dlg.ontouchend = (e) => {
    if (x0 == null) return;
    const dx = e.changedTouches[0].clientX - x0;
    x0 = null;
    if (Math.abs(dx) < 50) return;
    i = dx < 0 ? Math.min(i + 1, PASOS.length - 1) : Math.max(i - 1, 0);
    pintar();
  };
  pintar();
  if (!dlg.open) dlg.showModal();
  // showModal enfoca el primer botón («Saltar»): mejor «Siguiente».
  dlg.querySelector('[data-bv="siguiente"], [data-bv="fin"]')?.focus();
}
