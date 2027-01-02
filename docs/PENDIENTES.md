# Pendientes de Tréboles

Lista viva. Lo arreglado se tacha con su versión; lo que deja de tener sentido se quita. Por gravedad.

## Para Javi

Lo que solo puede hacer Javi. Claude apunta aquí una frase cuando necesita algo suyo.

- **Comprobar que Render llega al Geoportal** (1.21.0). Desde la nube del agente contesta bien, pero Render tiene otra IP y no se ha podido
  probar. Cuando el sitio de pruebas (treboles-pruebas.onrender.com) esté en 1.21.0 y el Ministerio siga caído, abrir
  `/api/status`: tiene que salir `usingBackup: true` y `backupVia: "geoportal"`. Si sale un error en `backupError` con un 403, avisar a Javi
  (no se rodea nada). GasolAPP ya no se usa: su autor no contestó (9/12) y sus precios eran los mismos del Ministerio.

- **Las condiciones de tréboles de la app caducan el 31/12/2026.** La acción «Avisos» compara cada día las condiciones de la app con la web de Club MAPFRE y abre «Avisos del taller» si cambian; Claude prepara el cambio y Javi solo lo confirma (regla del candado). La web de Club MAPFRE todavía dice «válida hasta el
  31 de diciembre de 2026» (7/12). Cuando publiquen las de 2027, Claude te dirá qué cambia; tú lo confirmas.
  **24/12:** la web de Club MAPFRE contesta 403 a la nube del agente (no se rodea), así que no he podido volver a leerla. **Javi:** entre
  el 28 y el 31 abre en el móvil https://www.mapfretecuidamos.com/particulares/ahorro-y-treboles/ahorro-al-repostar/ y dime hasta qué
  fecha valen y qué porcentajes pone. Si no se cambia nada, el 1/1 la app sigue contando los tréboles y avisa arriba de «Oferta sin confirmar».
  **28/12 (lo ha mirado Javi):** sin cambios. 6 % del 1 al 5 y 3 % el resto; compra máxima de 100 € al día o 300 € en la semana; «Oferta
  válida hasta el 31 de diciembre de 2026». Todavía no hay condiciones de 2027: volver a mirarlo la primera semana de enero.
- La lista de adheridas se descarga sola cada día desde el 14/12/2026 (`adheridas.yml`, permiso de MAPFRE según Javi). Si la acción falla, «Enviar a Tréboles» sigue valiendo.

## Errores abiertos

- ~~**Con radios grandes solo llegaban las 400 gasolineras más cercanas, y las rutas largas se cortaban a las 600.**~~ (1.56.16). Ahora:
  las 400 más cercanas y las 100 más baratas del resto; en ruta, las más baratas de cada tramo de 50 km.

- **Dependemos del Geoportal de Gasolineras si el Ministerio cae** (1.21.0): es la web oficial del Ministerio, pero su API no está documentada
  (es la que usa su web) y falla con un 503 la mitad de las veces (se reintenta). Orden: Ministerio → copia de GitHub (si es de menos de 3 h) →
  Geoportal → copia vieja. Si cambia el formato, la app lo detecta y no lo usa. Vigilar: el estudio `docs/taller/informes/2026-12-09-geoportal.md`.

- **El Ministerio no publicaba precios el 7/12 (503 durante horas).** Resuelto en la 1.18.0 con la copia en GitHub (rama `datos`) y el aviso arriba. Comprobar tras pasar a la web: que el trabajo «Copia de precios» haya creado la rama `datos` en cuanto el Ministerio responda.

## Vigilar (copia de precios)

- El cron de GitHub se salta ejecuciones; por eso el trabajo es una cadena: cada ejecución copia cada 30 min durante ~5 h 30 y lanza la siguiente (las programadas solo la rearrancan si se rompe). Ya no hace falta ninguna tarea de Claude que lo empuje.
- La misma cadena mantiene despierta la web de 7:00 a 23:00 (una visita cada 10 min mientras espera): unas 500 h de las 750 gratis al mes de Render. Si un día Render avisa de que se acaban las horas (p. ej. con el sitio de pruebas siempre despierto), acortar esa franja.
- Histórico propio (1.31.0): el trabajo de la copia guarda en la rama `datos` también `hoy.json`, `ayer.json` y `tendencia.json` (ver `server/historial.js`). El servidor los usa para la flecha de ayer y la tendencia cuando el Ministerio no da sus datos diarios. Empezó el 14/12/2026: la tendencia se completa a los 15 días.
- Sincronizar entre dispositivos (1.30.0): Supabase, proyecto `treboles` (vbbgtdbsvrzvxubmvfwo, plan gratuito, en la organización de Javi). Tabla `public.sync` (id = SHA-256 del código, bloque cifrado) con RLS y sin políticas; solo `sync_get` y `sync_put` para `anon`. Si la vigía falla en «Mantener despierta la sincronización», el proyecto se ha pausado: Javi lo reactiva en supabase.com. No cambies la sal ni las vueltas de PBKDF2 de `shared/sincronizar.js`: los códigos de Javi dejarían de leer sus datos.
- Fuentes de reserva del Geoportal y del Ministerio (Excel, ficheros GPS): interfaces internas sin documentar. Si cambia el formato
  o contestan 403/429, se para y se apunta aquí; no se rodea.

## Decisiones tomadas (para no repetir el estudio)

- **Tarjetas «Mejor Club MAPFRE» / «Mejor sin Club MAPFRE» (14/12/2026, 1.32.0):** se eligen entre las abiertas ahora (u horario
  desconocido); si la mejor de todas está cerrada, se dice debajo («🔒 Mejor, pero cerrada ahora»). Si no hay ninguna abierta, la mejor
  con su «cerrada ahora». Propuesta del 14/12, decidida sin preguntar (Javi pidió mejorar sin preguntar).

- **«Valor del tiempo» / margen de ahorro mínimo (9/12/2026): NO.** Se midió con datos reales (300 búsquedas, 13:45): un margen
  de 0,30 / 0,50 / 1,00 € («si la más barata ahorra menos, aconseja la más cercana») cambia la recomendación en el 8 / 12 / 21 %
  de las búsquedas para ahorrar de media 1,7 km y 3 minutos de ida, a cambio de pagar 0,17-0,47 € más y de que la aconsejada ya
  no sea la más barata. Poco beneficio para un cambio muy visible. En su lugar se enseñan los minutos de ida (1.27.0).

## Mejoras propuestas (decide Javi o se hacen cuando toque)

- **Letra del botón «Cómo llegar» de «Te aconsejo» en 11 marcas (visto el 2/1).** Usa los colores del cuadradito de la marca, pensados para
  letras grandes: Leclerc 2,35:1, Plenergy 2,61, Tamoil 3,06, Naturgy 3,12, Galp 3,40, Shell 3,46, Supeco 3,51, BP 3,68, Petroprix 4,02,
  Petrocat 4,05, EasyGas 4,40 (lo recomendable es 4,5). Va con la decisión de abajo sobre colores claros. Opción A: oscurecer un poco el
  color en ese botón, conservando el tono. Opción B: botón blanco con letra oscura en todas. Opción C: dejarlo.
- **En el ordenador (1440×900), la cabecera y el buscador ocupan casi toda la columna izquierda** y la lista queda en una franja de unos
  200 px. Compactarlos es un cambio de diseño: decide Javi.

- ~~Con el tope gastado, «Más tréboles» decía «Ninguna abierta da tréboles por aquí»~~ (1.56.20).
- **Jerarquía visual (29/12).** En la ficha, los precios quedan muy abajo y la etiqueta «vs media» sale cortada; «Desde ayer = ayer» sale en
  rojo sin haber cambio. Falta que Javi diga si se arregla.

- ~~Textos viejos sobre «Te quedan (L)» en el README y en `revisar-app`~~ (2/1, solo documentación).

- **«Desde ayer = ayer» (visto el 28/12).** Cuando la media no cambia, el resumen de «Cerca» repite «ayer». Poner «Desde ayer, igual».

- **Europa (pedido por Javi el 26/12, después de arreglar el recorte).** Estudiar primero Francia (datos oficiales abiertos, sin marca).
  Los tréboles solo valen en España. `cerrar-version.mjs` tampoco sube `VERSION` si solo cambia `shared/` (la app lo guarda): arreglarlo.

- **Letra blanca sobre marcas de color claro (26/12).** En «Te aconsejo» y en la cabecera de la ficha, el texto blanco pequeño sobre el naranja o
  verde claro de algunas marcas se lee regular al sol: Repsol 2,86:1, Galp 2,87, Petroprix 3,11, Supeco 2,57, Tamoil 2,51, EasyGas 3,2, BP 3,68
  (lo recomendable es 4,5). Opción A: oscurecer un poco el color de fondo de esas marcas (el logotipo no cambia). Opción B: dejarlos como están.

- ~~**El aviso «Escribe una dirección o pulsa 📍 para buscar cerca de ti» sigue en pantalla después de buscar**~~ (1.56.7) (visto el 25/12 con `ver-movil.mjs` en demo: tapa la leyenda del mapa y, en Ajustes, una fila). Mirar si debería quitarse en cuanto hay una búsqueda.
- **Estudio de funciones (22/12/2026)**, mirando GasAll, GasofApp, KilGas, HispaFuel, FuelMaps y Android Auto:
  - ~~Avisos de bajada de precio con la app cerrada~~ (1.50.0: Android instalada; ninguna de las apps mirada lo tiene).
  - Widget en la pantalla de inicio (GasAll, KilGas, HispaFuel): una PWA no puede tenerlo en Android ni en iPhone. Lo más parecido ya existe (accesos directos del icono). No.
  - Android Auto: no admite webs; Google Maps ya enseña precios. No.
  - «Qué día de la semana sale más barato» con nuestro histórico de 14 días por gasolinera: cuando haya 4-6 semanas de datos (rama `datos`), estudiar si hay un patrón real antes de enseñarlo.
  - Puntos de recarga eléctrica y AdBlue (FuelMaps): el Ministerio no los da en la misma fuente; fuera del objetivo (tréboles).

- ~~Plan de repostaje y «Mis rutas»: botones y hora de salida pequeños~~ (1.20.3 y 1.20.4).
- (Hecho: la app avisa cuando la oferta ha caducado —cabecera «puede haber caducado»— y el workflow «Avisos» abre una incidencia
  14 días antes del 31/12.)
- Fase 2 (pedido por Javi el 6/12): que Jauría pueda leer los precios. Un fichero con versión (`v1`) que GitHub Actions
  calcule cada 30 minutos y publique en GitHub Pages, para no depender de que Render esté despierto.
- `render.yaml` en el repositorio para que la configuración de Render (web y pruebas) quede escrita.
