// Textos de espera cuando no llegan los precios. Sin cobertura (túnel, campo,
// modo avión) no es que «el servidor se esté despertando»: lo decimos como es.

/**
 * ¿El 503 es porque la descarga de precios falló (y no solo que aún se está
 * haciendo)? El servidor lo dice en el texto del error («Sin datos de precios: …»).
 */
export const fuenteCaida = (status = 0, detalle = '') => status === 503 && /^Sin datos de precios/.test(detalle);

/** Frase corta para el aviso de «precios guardados». */
export function avisoGuardados(online = true, status = 0, detalle = '') {
  if (online === false) return 'Sin cobertura: se actualizan solos cuando vuelva la conexión…';
  if (fuenteCaida(status, detalle)) return 'El Ministerio no responde ahora mismo; se actualizan solos cuando vuelva…';
  return 'El servidor se está despertando, se actualizan solos en cuanto responda…';
}

/** Título cuando aún no hay nada que enseñar. `status` es el código HTTP del fallo (0 si no hubo respuesta). */
export function tituloEspera(online = true, status = 0, detalle = '') {
  if (online === false) return 'Sin cobertura en el móvil';
  if (fuenteCaida(status, detalle)) return 'El Ministerio no responde ahora mismo';
  if (status === 503) return 'El servidor está descargando los precios del Ministerio';
  return 'El servidor se está despertando';
}

/** Aviso breve (toast) tras pulsar «Actualizar» sin conseguirlo. */
export function toastSinRespuesta(online = true, status = 0, detalle = '') {
  if (online === false) return 'Sin cobertura: la lista se actualizará sola cuando vuelva la conexión';
  if (fuenteCaida(status, detalle)) return 'El Ministerio no responde ahora mismo: la lista se actualizará sola cuando vuelva';
  return 'El servidor se está despertando: la lista se actualizará sola en cuanto responda';
}

/** Frase pequeña bajo el título de espera. */
export function notaEspera(online = true, status = 0, detalle = '') {
  if (online === false) return 'Se actualiza cuando vuelva la cobertura.';
  if (fuenteCaida(status, detalle)) return 'Los precios vienen del Ministerio: en cuanto los publique, aparecen solos.';
  return 'La primera vez del día puede tardar hasta un minuto.';
}
