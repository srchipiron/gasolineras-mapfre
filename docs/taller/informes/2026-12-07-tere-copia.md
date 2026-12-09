# Tere · 7/12/2026 · Copia de precios y aviso (1.18.0)

**Qué pasó:** el Ministerio dio 503 durante horas. Mi pase a `main` reinició Render y se perdió la caché: la app se quedó en «descargando los precios…». GasolAPP (la app de otro desarrollador) siguió enseñando precios: dice «Precios del Ministerio, actualizados cada 30 minutos», así que guarda su propia copia.

**Qué hay:**
- `.github/workflows/copia-precios.yml`: cada 30 min descarga los precios y los guarda en la rama `datos` (una sola confirmación que se reescribe). Si el Ministerio no responde, avisa pero no falla.
- `server/copia.js` y `store.js`: si el Ministerio falla, el servidor lee esa copia (solo si no tiene nada o la copia es más nueva).
- Aviso arriba en la app cuando los precios no son de ahora (`status.stale`). Captura a 390×844 con datos de demostración: (captura borrada en la limpieza del 9/12).
- Pruebas: `test/copia.test.js` (9). `npm test` en verde (185).

**Sin comprobar:** la descarga real desde GitHub (el Ministerio sigue caído, no hay datos reales). Se comprobará con el primer trabajo que acabe bien. Señal: la rama `datos` existe y `/api/status` pasa a `usingBackup: false` cuando el Ministerio vuelve.

**Descartado:** el Geoportal (geoportalgasolineras.es) como segunda fuente: sus llamadas internas piden autenticación o dan el mismo 503.
