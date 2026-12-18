// Textos de espera cuando no llegan los precios. Sin cobertura (túnel, campo,
// modo avión) no es que «el servidor se esté despertando»: lo decimos como es.

/** Frase corta para el aviso de «precios guardados». */
export function avisoGuardados(online = true) {
  return online === false
    ? 'Sin cobertura: se actualizan solos cuando vuelva la conexión…'
    : 'El servidor se está despertando, se actualizan solos en cuanto responda…';
}

/** Título cuando aún no hay nada que enseñar. `status` es el código HTTP del fallo (0 si no hubo respuesta). */
export function tituloEspera(online = true, status = 0) {
  if (online === false) return 'Sin cobertura en el móvil';
  if (status === 503) return 'El servidor está descargando los precios del Ministerio';
  return 'El servidor se está despertando';
}

/** Aviso breve (toast) tras pulsar «Actualizar» sin conseguirlo. */
export function toastSinRespuesta(online = true) {
  return online === false
    ? 'Sin cobertura: la lista se actualizará sola cuando vuelva la conexión'
    : 'El servidor se está despertando: la lista se actualizará sola en cuanto responda';
}

/** Frase pequeña bajo el título de espera. */
export function notaEspera(online = true) {
  return online === false
    ? 'Se actualiza cuando vuelva la cobertura.'
    : 'La primera vez del día puede tardar hasta un minuto.';
}
