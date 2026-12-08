# Tere · 8/12/2026 · Reserva con GasolAPP (1.19.0)

**Qué pasó:** el Ministerio siguió en 503. GasolAPP seguía con precios de esa misma madrugada (su `updatedAt` era 8/12 00:07 UTC), así que tenía una fuente viva. Javi le escribió al autor y contestó que podemos usar su servidor.

**Qué hay:**
- `server/gasolapp.js`: lee `universodrago.com/api/gasolapp/es/stations` y lo convierte al formato de la app (precios en milésimas, provincia por código INE, hora UTC a peninsular). Solo traduce los carburantes que se saben seguro (g95, goa, gob, gop, g98, g95p, adb, glp, hvo, gnc, gnl, bdi); e10, gre, bet y h2 se ignoran por no saber su unidad o su carburante exacto.
- El servidor, si el Ministerio falla, mira a la vez la copia de GitHub y GasolAPP y usa la de precios más recientes (`newestOf`). El script de la copia de GitHub también prueba GasolAPP.
- El aviso de arriba dice «Los pasa GasolAPP» y la hora de los precios.
- Pruebas nuevas: `test/gasolapp.test.js` (8) y `copia.test.js` ajustado. Comprobado con el servidor real: 11 454 gasolineras, Almería a 390×844.

**Límites conocidos:** no trae si una gasolinera es de venta restringida (se tratan como públicas), ni el id de municipio (la gráfica de histórico de esas gasolineras no sale mientras se use la reserva), ni márgenes.

**Señal de que sirve:** `/api/status` con `usingBackup: true` y `backupVia: "gasolapp"` mientras el Ministerio cae, y la rama `datos` creada por el trabajo de GitHub.
