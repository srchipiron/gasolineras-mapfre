// El aviso pequeño de abajo («toast»). Una «pista» (p. ej. «Escribe una dirección o pulsa 📍…» al abrir la app sin
// ubicación) se quita en cuanto el usuario hace lo que pide: buscar, localizarse o cambiar de pestaña. Si no, se
// quedaba encima de la lista y del mapa recién buscados.
export function crearToast(elemento, { setTimeout: poner = setTimeout, clearTimeout: quitar = clearTimeout } = {}) {
  const el = () => (typeof elemento === 'function' ? elemento() : elemento);
  let temporizador;
  let esPista = false;

  function mostrar(msg, ms = 3500, { pista = false } = {}) {
    const caja = el();
    caja.textContent = msg;
    caja.classList.add('show');
    esPista = pista;
    quitar(temporizador);
    temporizador = poner(() => { caja.classList.remove('show'); esPista = false; }, ms);
  }

  function quitarPista() {
    if (!esPista) return;
    quitar(temporizador);
    el().classList.remove('show');
    esPista = false;
  }

  return { mostrar, quitarPista };
}
