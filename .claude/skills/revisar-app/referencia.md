# Trucos técnicos para probar Tréboles

## Arrancar y ver la app

- **Playwright y Chromium ya están instalados en la nube.** `require('playwright')` funciona; no hagas `playwright install`.
- **El GPS no funciona en Playwright.** Busca por dirección («Almería», «Sevilla», «Madrid») o pon `geolocation` en el contexto.
- **La bienvenida sale la primera vez.** `ver-movil.mjs` la salta con `localStorage['gm.bienvenida.v2']`.
- **Capturas que vaya a ver Javi**: `deviceScaleFactor: 2`.

## Datos del Ministerio

- **Node en la nube no usa el proxy solo.** Para descargar del Ministerio o de Club MAPFRE: `NODE_USE_ENV_PROXY=1 NODE_EXTRA_CA_CERTS=/root/.ccr/ca-bundle.crt npm start`.
- **El Ministerio a veces da 503 durante horas** (pasó el 7/12 y sigue a rachas en diciembre). No es un fallo de la app: prueba con `npm run demo` y vuelve a mirar al final. Orden de las fuentes: Ministerio → copia de GitHub (rama `datos`) → Geoportal → Excel → ficheros GPS → copia vieja. Estudios en `docs/taller/informes/2026-12-09-*.md`.
- **Si un servidor falla «a veces» y tus reintentos fallan siempre, mira la conexión.** `curl` (conexión nueva cada vez) acertaba 12 de 16; `fetch` de Node (conexión reutilizada), 3 de 16. Con `Connection: close`, 15 de 16. Mide con el mismo cliente que usa la app.
- **Si una fuente de datos parece muerta, mira cómo la carga una app que sí funciona** (su web y lo que pide al abrir) antes de darla por perdida. Y antes de depender de los datos de una app de terceros, compáralos con la fuente oficial.
- **Si un servidor contesta 403 o 429, no se rodea**: se para y se apunta en `docs/PENDIENTES.md`. La web de Club MAPFRE da 403 a la nube: las condiciones las mira Javi.

## Pruebas

- **`treblesFor` redondea a céntimos** (34,50 € al 3 % = 1,04): al comparar tréboles en una prueba, deja medio céntimo de margen.
- **Si una prueba falla en todas las ramas a la vez, busca algo que dependa de la fecha**: cambio de mes, días 1 a 5, «hoy», la caducidad del 31/12. Una prueba con fecha fija tiene que pasar `now` a todo lo que poda o caduca, no solo a la función que llamas.
- **Un script que corre en un workflow se prueba también por el camino que sí guarda**, no solo por el que falla. `importar-adheridas.mjs` pasó días sin guardar una lista buena.

## GitHub Actions

- **El cron de GitHub se salta casi todas las ejecuciones en un repositorio tranquilo.** Para algo periódico se usa una cadena: la ejecución trabaja unas horas y lanza la siguiente con `gh workflow run`. Así lo hace `copia-precios.yml`. No se pagan turnos de Claude para pulsar un botón.
