# Auditoría completa del código (22/12/2026, jefe de taller) — 1.50.1

Revisión en tres partes (servidor y copias, lógica compartida, app del móvil). Cada fallo se comprobó antes de
arreglarlo; todos llevan su prueba (`test/auditoria.test.js`, `sincronizar`, `server`, `copia`, `gps`, `geocode`, `pwa`).

## Arreglado

| Gravedad | Dónde | Qué pasaba |
|---|---|---|
| Crítica | server/app.js | Una petición con ruta rara («//[») tumbaba el servidor entero. Ahora: 400. |
| Alta | shared/sincronizar.js | Repostajes apuntados en dos dispositivos antes de sincronizar: se perdían los de uno. Ahora se juntan por id, con lista de borrados (`gm.log.borrados.v1`). |
| Alta | public/sw.js | Faltaba `/shared/avisos.js` en la precarga: sin cobertura, la app salía en blanco la primera vez tras actualizar. Test nuevo que recorre todos los imports. |
| Alta | public/sw.js | Sin cobertura, `/?accion=carnet` y el toque en un aviso fallaban (la caché no ignoraba el «?…»). |
| Alta | public/js/store.js | Un dato con forma equivocada (copia o sincronización) dejaba la app rota hasta borrar datos. |
| Alta | server/store.js | La mejora en segundo plano (Geoportal) pisaba los precios del Ministerio si este volvía mientras tanto. |
| Alta | server/gps.js | Hora en UTC: de madrugada el historial apuntaba los precios en el día anterior. |
| Media | shared/treboles.js | GLP/GNC con «Club MAPFRE» gastaba tope sin dar tréboles; importes en texto se concatenaban. |
| Media | shared/horario.js | «cierra a las 00:00» en las de 24 h varios días; «23:59» no era medianoche; sin «abre…» si solo abre un día. |
| Media | server/minetur.js | Un registro roto del Ministerio tiraba toda la descarga. |
| Media | server/services.js | Historial de estaciones sin municipio: 30 peticiones fallidas por ficha. Geocoder: cola sin límite. |
| Media | server/app.js, adheridas.js | Los ids de la reserva Excel («x…_…») no se podían abrir ni emparejar. Campos no texto daban 500. |
| Media | copia-precios.yml | Si fallaban las teselas, el empuje forzado las borraba; una vuelta lenta podía pasar del tiempo del trabajo. |
| Media | public/js/app.js | Ruta lenta pisaba un track abierto después; reintentos en paralelo mientras Render despierta. |
| Baja | varios | Intro en «＋ Adherida» abría además la ficha; ficha cortada a 320 px; aviso más claro al abrir un enlace `#sync=`; `api.get` con `null`; formulario de repostaje sin precios. |

## Revisado y bien
Sin XSS (se probaron cargas maliciosas en todos los datos guardados); `ADMIN_KEY` con comparación segura; cuerpos
limitados; ficheros estáticos sin salir de su carpeta; matemática de tréboles, semanas y cambios de hora correcta.

## Pendiente (propuestas, sin construir)
- **Plan de ruta con varias paradas el mismo día**: cada parada cuenta los tréboles como si fuera la única del día
  (el tope de 100 €/día se reparte mal). Cambia qué parada se elige: mejor como tarea aparte.
- **Tarjeta Repsol sin tope**: el código mira `rule.noCap`, pero nada lo pone. Que decida Javi si existe esa excepción.
- Favoritas y vehículos se siguen sincronizando «gana el último cambio» (menos grave que los repostajes).
- Hora de «ahora» del ETA en rutas (se cuenta desde el inicio de la ruta, no desde donde vas).
- `/api/history` usa la fecha del servidor (UTC) para el punto de hoy entre las 00:00 y las 01:00/02:00.
- Ficheros temporales `.tmp` con nombre fijo en `publish.js` y `tendencia.js`.
