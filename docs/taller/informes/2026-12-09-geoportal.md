# Investigación · 9/12/2026 · ¿Sirve el Geoportal de Gasolineras como reserva oficial?

Solo investigación: no se ha cambiado código, ni Render, ni GitHub. Todo se probó desde la nube del agente (con un
`User-Agent` que se identifica: `TrebolesInvestigacion/1.0` + la dirección del repo), sin cookies, sin sesión y sin
saltarse nada.

## Respuesta corta

**Sí, el Geoportal sirve como reserva oficial, con dos «peros».** Es la web oficial del propio Ministerio
(`geoportalgasolineras.es`), no pide iniciar sesión, no tiene Cloudflare ni captcha, contesta a un cliente sin
navegador y **devuelve toda España en una sola petición** (11.144 gasolineras, con precio, dirección, horario y
coordenadas; la mayoría con fecha de hoy). Los peros: **falla más o menos la mitad de las veces con un 503** (hay
que reintentar) y **no he podido confirmar que sus `id` sean los mismos `IDEESS` del Ministerio** (de eso depende la
lista de adheridas).

## Qué miré y cómo

- Bajé la página (`/geoportal-instalaciones/Inicio`) y su `main.29ea3684b7b127ef.js`; ahí está la dirección base
  `https://geoportalgasolineras.es/geoportal/rest` y los nombres de las llamadas.
- Abrí la página con Chromium sin cabeza (Playwright) y anoté las llamadas que hace sola: todas `GET …/rest/…`,
  sin sesión (la única que menciona autenticación, `checkUsuarios`, contesta `error.generico.autenticacion` y la web
  funciona igual). No salió ningún captcha ni desafío.
- **Qué no hice:** no hay panel de «Red» a la vista en la nube, y no pulsé yo el botón de buscar Almería en la web.
  El cuerpo de la búsqueda lo saqué del código de la web (objeto de filtros) y lo **reproduje con `curl`**; funciona.
  Si Javi quiere ver lo mismo en su navegador: F12 → Red → Fetch/XHR → buscar Almería → `busquedaEstaciones`.

## Las peticiones

Todas contra `https://geoportalgasolineras.es/geoportal/rest`. Cabeceras necesarias: `Content-Type: application/json;
charset=UTF-8` y **`Accept: application/json`** (sin esa, contesta en XML).

| Método | Ruta | Para qué | Resultado |
|---|---|---|---|
| GET | `/getProvincias` | 52 provincias `{id:"04", nombre:"ALMERÍA"}` | 200 |
| GET | `/productosTerrestres` | carburantes con su `id` | 200 |
| GET | `/tiposEstacion` | `["EESS","EMBARCACION"]` | 200 |
| POST | `/busquedaEstaciones` | **lista completa con precios** | 200 (o 503 intermitente) |
| POST | `/busquedaEstacionesMapa` | versión ligera para pintar el mapa | 200 (o 503 intermitente) |
| POST | `/busquedaEstacionesInfo` | detalle (no probada, no hace falta) | — |

Carburantes (`idProducto`), los más útiles: `1`=G95E5 (gasolina 95), `23`=G95E10, `20`=G95E5+, `3`=G98E5,
`21`=G98E10, `4`=GOA (gasóleo A), `5`=GOA+ (premium), `6`=GOB, `17`=GLP, `18`=GNC, `19`=GNL.

### Cuerpo de la búsqueda (el que usa la web)

```json
{"tipoEstacion":"EESS","idProvincia":"04","idMunicipio":"","idProducto":"1","rotulo":"",
 "eessEconomicas":false,"conPlanesDescuento":false,"horarioInicial":"","horarioFinal":"",
 "calle":"","numero":"","codPostal":"","tipoVenta":null,"tipoServicio":null,"idOperador":null,
 "nombrePlan":"","idTipoDestinatario":null,"x0":null,"y0":null,"x1":null,"y1":null}
```

### Trozo de respuesta (`busquedaEstaciones`, Almería, gasolina 95)

```json
{"bbox":{"x0":-3.003944,"y0":36.709667,"x1":-1.66425,"y1":37.859639},
 "estaciones":[{"precio":1.519,
  "estacion":{"id":9462,"rotulo":"CEPSA-MOEVE","operador":"EMPRESAS DEL GRUPO MOEVE",
   "direccion":"POLIGONO P.I. EL REAL, S/N","codPostal":"04628","provincia":"ALMERÍA","municipio":"Antas",
   "fechaPvp":"09/12/2026","horaPvp":"07:16","tipoVenta":"P","horario":"L-D: 06:00-22:00",
   "coordenadaX_dec":-1.900306,"coordenadaY_dec":37.260306,"nombreCCAA":"Andalucia", "…":"…"}}]}
```

Son datos de empresas públicos (no personales). Ojo: el precio viene en euros con decimales (`1.519`), **un solo
precio por gasolinera y por carburante** (el que se pide en `idProducto`).

`busquedaEstacionesMapa` devuelve algo más corto: `{"estaciones":{"bBox":…,"listaEstaciones":[{"id":5561,
"precio":1.279,"coordenadaX_dec":-2.80,"coordenadaY_dec":36.77,"imagenEESS":"…","rango":1}]}}`. Sin nombre ni
dirección, solo para pintar puntos.

## Las tres preguntas

**1. ¿Funciona sin iniciar sesión? Sí.** Ni cookies ni claves. No envié ninguna.

**2. ¿Todas las gasolineras de una vez? Sí, y por carburante.**
- `idProvincia: null` (y sin cuadro) → **toda España en una respuesta**: 11.144 gasolineras en gasolina 95 (10,7 MB) y
  11.861 en gasóleo A (11,4 MB). Las 52 provincias, incluidas Baleares, Canarias, Ceuta y Melilla. Sin ids repetidos
  y todas con precio.
- No hace falta ir provincia a provincia ni por cuadros. Si se quisiera: `idProvincia:"04"` da una provincia (≈210 KB),
  y los cuadros `x0,y0,x1,y1` funcionan **solo** en `busquedaEstacionesMapa` (en `busquedaEstaciones` los ignora y
  devuelve todo).
- Hay que pedir **un carburante por petición** (con `idProducto: null` devuelve un solo precio sin decir de qué
  carburante, no sirve). Para cubrir lo que usa la app serían unas 6-8 peticiones de ~11 MB.
- Frescura de la muestra (gasolina 95): 5.477 con fecha de hoy, 2.308 del 7/12, 1.012 del 8/12, el resto más antiguas
  (como en el Ministerio: cada gasolinera comunica cuando cambia).
- Sin compresión (no manda `Content-Encoding`), así que cada petición son de verdad ~11 MB.

**3. ¿Responde a un cliente sin navegador? Sí.** `curl` normal, con `User-Agent` propio, contesta igual que el
navegador. No vi `cf-ray`, `Server: cloudflare`, captcha ni desafío. El servidor es Apache (`Server: Apache`).

## Los dos «peros»

- **503 intermitente.** De unas 25 peticiones, **más o menos la mitad** dieron el 503 de Apache («maintenance
  downtime or capacity problems»), incluidas llamadas pequeñas como `getProvincias` o `/robots.txt`. No es bloqueo
  contra nosotros (cambia de una petición a la siguiente, a veces sí y a veces no, con el mismo cliente): parece un
  servidor del grupo caído. **Reintentando a los 4 segundos salió siempre en 1-3 intentos** (máximo 3 seguidos
  fallidos). Cada fallo tarda ~2,5 s; los aciertos, ~1 s. Es otro servidor distinto del Ministerio caído (ese contesta
  `Microsoft-HTTPAPI/2.0`; lo comprobé hoy: sigue en 503).
- **Identificadores (resuelto después, ver `2026-12-09-gasolapp-origen.md`).** El Geoportal da `estacion.id` (p. ej.
  9462) y el Ministerio usa `IDEESS`. Con la lista de adheridas (por `IDEESS`), 3.316 de 3.340 aparecen con ese mismo
  número en el Geoportal, así que **son el mismo identificador**. Lo que sigue es lo que pensaba antes, ya superado:
  no lo había podido comprobar: el Ministerio sigue caído y el fixture
  `test/fixtures/minetur-sample.json` es inventado (sus ids no casan con los reales). Si no coincidieran, la lista de
  adheridas (`config/adheridas.json`, por `IDEESS`) no serviría con esta fuente. **Hay que comprobarlo con una copia
  real de la rama `datos`** (que sí es del Ministerio) antes de usar el Geoportal.

## Cómo se encajaría (idea, no construido)

`server/geoportal.js` parecido a `server/gasolapp.js`: por cada carburante, `POST busquedaEstaciones` sin provincia,
reintento tras 4 s hasta 6 veces, juntar por `id`, convertir a milésimas y a nuestro formato (fecha `dd/mm/aaaa` y hora
`HH:MM` peninsular; coordenadas ya vienen en grados). Prioridad: **Ministerio → copia de GitHub (<24 h) → Geoportal →
GasolAPP → copia vieja**: el Geoportal es oficial, así que iría **antes** que GasolAPP (que depende de que su autor
deje pasar). Pedirlo solo al refrescar la caché (cada 2-3 horas como mucho), no por cada visita.

## Lo que no he podido comprobar / cautelas

- **Condiciones de uso.** `robots.txt` no existe (404) y no encontré un aviso legal que lo prohíba, pero no leí los
  términos. Es de un organismo público, conviene usarlo con educación: pocas peticiones, `User-Agent` que nos
  identifique, nada de ráfagas.
- Es la interfaz interna de su web, **no una API documentada**: puede cambiar sin avisar. Que haya un test que
  compruebe la forma de la respuesta y el vigía lo cace.
- Faltan por mirar: `tipoVenta` (`P` público 10.980, `R` restringido 164: sí viene), municipio por id (no viene el
  `idMunicipio`, solo el nombre), y cuánta memoria gasta Render gratis al parsear 8 respuestas de 11 MB (hacerlo de
  una en una).
- No hay nada que ocultar: en este informe no hay cookies, ni claves, ni datos personales.

## Recomendación

1. **Sí: montar el Geoportal como fuente de reserva oficial**, por delante de GasolAPP, con reintentos.
2. ~~Comprobar que los `id` coinciden con los `IDEESS`~~: hecho, coinciden (ver `2026-12-09-gasolapp-origen.md`).
3. GasolAPP, además, resulta ser un reempaquetado de estos mismos datos del Ministerio, así que no se pierde nada al
   dejarla.
4. Ninguna protección contra bots que rodear: no la hay. Si algún día aparece un captcha o un bloqueo, se para y se
   le dice a Javi.
