# Tere · 8/12/2026 · Reserva con GasolAPP (1.19.0)

**Qué pasó:** el Ministerio siguió en 503. GasolAPP seguía con precios de esa misma madrugada (su `updatedAt` era 8/12 00:07 UTC), así que tenía una fuente viva. Javi le escribió al autor y contestó que podemos usar su servidor.

**Qué hay:**
- `server/gasolapp.js`: lee `universodrago.com/api/gasolapp/es/stations` y lo convierte al formato de la app (precios en milésimas, provincia por código INE, hora UTC a peninsular). Solo traduce los carburantes que se saben seguro (g95, goa, gob, gop, g98, g95p, adb, glp, hvo, gnc, gnl, bdi); e10, gre, bet y h2 se ignoran por no saber su unidad o su carburante exacto.
- Prioridades (1.20.0, por petición de Javi: no depender de GasolAPP salvo que no quede otra): Ministerio → copia de GitHub si tiene menos de 24 h → GasolAPP → copia vieja (`byPriority`). A GasolAPP ni se le pregunta si hay copia buena. La copia de GitHub solo guarda datos del Ministerio.
- El aviso de arriba y Ajustes dicen la fuente de los precios (`fuentePrecios`) y la hora.
- Pruebas nuevas: `test/gasolapp.test.js` (8) y `copia.test.js` ajustado. Comprobado con el servidor real: 11 454 gasolineras, Almería a 390×844.

**Límites conocidos:** no trae si una gasolinera es de venta restringida (se tratan como públicas), ni el id de municipio (la gráfica de histórico de esas gasolineras no sale mientras se use la reserva), ni márgenes.

**Señal de que sirve:** `/api/status` con `usingBackup: true` y `backupVia: "gasolapp"` mientras el Ministerio cae, y la rama `datos` creada por el trabajo de GitHub.
