// El aviso de precio objetivo de una favorita cuenta lo que te queda (con tréboles),
// aunque el precio grande sea siempre el del surtidor: si el surtidor está por encima
// de tu objetivo, hay que decir que el «por debajo» es gracias a los tréboles.

/** Texto de la insignia, o null si no está por debajo del objetivo. */
export function textoObjetivo({ price, effective, target }) {
  if (target == null || !(effective <= target)) return null;
  return price > target ? '🔔 Con tréboles, por debajo de tu objetivo' : '🔔 Por debajo de tu objetivo';
}
