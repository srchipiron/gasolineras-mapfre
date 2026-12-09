# Tere · 9/12/2026 · Que la copia de precios se renueve de verdad (1.22.0 y 1.23.0)

**Qué pasaba.** El Ministerio sigue en 503 desde el 7/12. El cron de GitHub («cada 30 min») solo se lanzó 3 veces en 2 días, así
que la copia casi nunca estaba fresca y Render caía a un Geoportal que desde allí falla a rachas.

**Qué hay (1.22.0).** Cron cada 10 min (`3,13,23,33,43,53`); si una ejecución no consigue precios, se relanza sola a los 3 minutos
hasta 5 veces seguidas (`reintento`, con `actions: write`; nunca un bucle sin fin); las vueltas del Geoportal se reparten en unos
10 minutos (esperas 30/60/120/180/240 s); el servidor, con una copia de más de 45 min, sigue probando el Geoportal en segundo plano
(`upgradeInBackground`); la copia anota su `origen` y el aviso de la app dice la fuente real.

**Qué hay (1.23.0).**
- `server/xls.js`: lector mínimo de Excel antiguo (contenedor OLE2 con DIFAT y mini-flujo; BIFF8 con SST+CONTINUE, LABELSST, LABEL,
  NUMBER, RK, MULRK), sin dependencias. El Excel real (7,9 MB, 11 549 filas) se lee en ~70 ms.
- `server/excel.js`: lo convierte en copia. El Excel no trae IDEESS: se recupera por coordenadas con la última copia (11 544
  gasolineras, 2 sin pareja; 3 331 de las 3 340 adheridas presentes); las sin pareja llevan un id derivado (`x<lat>_<lon>`, con sufijo
  si comparten punto) que no choca con ningún IDEESS.
- `server/gps.js`: último recurso, los zips diarios de `geoportal.minetur.gob.es` (otro servidor). Aplican los precios a la última
  copia buena emparejando por coordenadas; ambiguas y sin pareja se descartan; los carburantes sin fichero se quitan. 11 287
  gasolineras con datos reales.
- Orden en el servidor y en el trabajo de GitHub: Ministerio → copia (<3 h) → búsqueda del Geoportal → Excel → copia vieja o GPS
  (el que tenga precios más nuevos).
- Pruebas: `xls.test.js` (con un generador de .xls en `test/helpers`), `excel.test.js`, `gps.test.js` y las de `copia.test.js`.
  227 en verde.

**Sin comprobar / límites.** Las tres fuentes son interfaces internas sin documentar. El Excel y la búsqueda comparten el mismo
servidor Apache (mismos 503). Los ficheros GPS solo se actualizan una vez al día. Sin copia previa, el Excel pone ids derivados
(las adheridas no casarían). No hubo 403/429 en ninguna.

**Señal de que sirve.** La rama `datos` con fecha de hoy y renovándose cada ~10 min; `/api/status` con `ready: true`, `count` > 10 000
y `backupVia`/`backupOrigin`. Mirar primero esto en el próximo turno.

## Corrección (1.23.1, misma tarde)

- **Fallo mío:** el trabajo de GitHub publicó los ficheros diarios de ayer (00:31) encima de la copia del Geoportal de las 15:25, y un
  reinicio de Render esperó minutos al Geoportal (en racha de 503) con una copia a mano. Arreglado: el script no pisa una copia más
  nueva; el servidor usa la copia al momento (aunque sea vieja) y los ficheros GPS entran en el intento en directo en segundo plano,
  donde solo ganan si son más nuevos. Orden final: Ministerio → copia (siempre) → en directo en segundo plano (Geoportal → Excel → GPS).
- Una tarea de la sesión de Tere lanza la copia cada hora (autorizado por Javi), porque el cron de GitHub no se lanzó ni una vez en 35 min.
