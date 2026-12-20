# Lecciones del taller de Tréboles

La memoria compartida de Gaspar y Tere. **Se lee al empezar cada turno.** Cada línea: fecha, quién y qué hacer
distinto. Como mucho 40; Tere quita las que ya no sirvan y junta las repetidas.

## Heredadas de Jauría (lo que allí costó aprender)

- 7/12 · montaje — Tras juntarse tu petición, saca la rama de nuevo de `origin/desarrollo`: si no, la siguiente arrastra lo viejo.
- 7/12 · montaje — Si una prueba falla en todas las ramas a la vez, no es de ninguna petición: busca algo que dependa de la fecha (cambio de mes, días 1 a 5, «hoy», la caducidad del 31/12).
- 7/12 · montaje — Si la guardia o un permiso te frena el commit, no lo rodees cambiando la configuración de git: termina, dilo en la página del taller y Tere lo ve.
- 7/12 · montaje — Para poner a trabajar a otro agente fuera de su hora, `send_message` a su sesión fija, nunca `fire_trigger` (abre una sesión nueva sin el repositorio).

## De Tréboles

- 7/12 · montaje — Node en la nube no usa el proxy por su cuenta: para descargar del Ministerio o de Club MAPFRE, `NODE_USE_ENV_PROXY=1 NODE_EXTRA_CA_CERTS=/root/.ccr/ca-bundle.crt`.
- 7/12 · montaje — El Ministerio a veces responde 503 un rato (pasó el 7/12): no es un fallo de la app. Prueba con `npm run demo` y vuelve a mirar al final.
- 7/12 · montaje — `treblesFor` redondea a céntimos (34,50 € al 3 % = 1,04): al comparar tréboles en una prueba, deja medio céntimo de margen.
- 7/12 · montaje — Desde la nube no se pueden borrar ramas (ni por `gh api` ni por `git push --delete`): no lo intentes; GitHub las borra al juntar.
- 7/12 · Tere — Render gratuito borra `data/` en cada despliegue: pasar a `main` reinicia la web y pierde la caché. Antes de pasar algo a `main`, mira que el Ministerio responde (`/api/status`).
- 8/12 · Tere — Si una fuente de datos falla, mira cómo la carga una app que sí funciona (su web y lo que pide al abrir) antes de dar por buena tu conclusión: el Geoportal parecía muerto y GasolAPP tenía la salida.
- 9/12 · Si una app de terceros te da datos, compara sus números con la fuente oficial antes de depender de ella: GasolAPP resultó ser el mismo Ministerio (99,95 % de precios iguales), y el Geoportal oficial servía de reserva sin permisos ni protección.
- 9/12 · Si un servidor externo falla «a veces» y tus reintentos fallan siempre, mira la conexión: `curl` (conexión nueva cada vez) acertaba 12 de 16 y `fetch` de Node (conexión reutilizada) 3 de 16. Probado con `Connection: close`: 15 de 16. Mide con el mismo cliente que usa la app, no con otro.
- 9/12 · Tere — El cron de GitHub Actions se salta casi todas las ejecuciones en un repositorio tranquilo (3 en 2 días con «cada 30 min»): no cuentes con él; pon varias entradas por hora y que el trabajo se relance solo si falla (con contador, sin bucle sin fin).
- 10/12 · El cron de GitHub no es de fiar (4 ejecuciones programadas en 3 días). Para algo periódico, una cadena: la ejecución trabaja unas horas en bucle y lanza la siguiente con `gh workflow run` (con GITHUB_TOKEN sí arranca otra). No pagues turnos de Claude para pulsar un botón.
- 14/12 · Gaspar — Cualquier cambio en `public/` (también solo CSS) pide subir `VERSION` de `public/sw.js`; si no, la app instalada puede seguir con la versión vieja.

## 2026-12-14 · Sincronización: un dato nuevo provocó recargas en bucle

Al añadir el carnet a la sincronización (1.34), los dispositivos con la app aún sin
actualizar «traían» ese dato en cada sincronización (no lo guardan como suyo), y
cada vez recargaban la página: bucle. Ahora `sync.js` solo trae las claves que
conoce y recarga como mucho una vez cada 2 minutos. Regla: antes de añadir una
clave a `CLAVES_SYNC`, comprobar qué hace con ella la versión anterior.

- **14/12/2026 · Se borró `desarrollo`.** Al activar «Automatically delete head branches», GitHub borró `desarrollo` en
  cuanto se juntó la petición `desarrollo` → `main` (#128), porque era su rama de origen. Gaspar no pudo trabajar el 15/12.
  Arreglo: para pasar a `main` se pide desde una rama temporal `promocion-X.Y.Z` (GUIA y papel de Tere). Lección: antes
  de cambiar un ajuste de GitHub, repasar qué ramas se usan como origen de peticiones.
- 16/12 · Gaspar — Un script que corre en un workflow tiene que probarse también por el camino que SÍ guarda, no solo por el que falla: `importar-adheridas.mjs` llevaba días sin poder guardar una lista buena (`const` dentro de un `if`).
- 17/12 · Gaspar — Una prueba con fecha fija (`now = 18/11`) falla el día que la fecha real pasa un límite (aquí 31 días): pasa `now` a todo lo que poda o caduca, no solo a la función que llamas.
- 21/12 · Gaspar — Antes de decir «pendiente de pasar a main», mira `git log origin/main..origin/desarrollo`: puede que Tere/jefe ya lo hayan pasado (pasó con la 1.39.1).
- 21/12 · Gaspar — Un `color: #fff` fijo sobre `var(--accent)` o `var(--company)` falla en el tema oscuro (ahí esos colores son claros): usa el token de texto del tema (`--accent-text`, `--company-text`).
