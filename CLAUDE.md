# Repostar con Tréboles (gasolineras-mapfre)

App web instalable (PWA) que busca la gasolinera más barata de España teniendo en cuenta los tréboles de Club MAPFRE (precio efectivo = precio de surtidor − tréboles). App no oficial. Precios del Ministerio (Minetur). Uso principal: el móvil de Javi, en coche y en moto. Javi no es programador: se le habla en castellano llano, sin jerga.

## Tecnología

- Node.js ≥ 20, sin framework y sin dependencias (`"type": "module"`).
- `server/`: servidor HTTP (`index.js` arranca, `app.js` rutas, `minetur.js` precios, `store.js` caché en `data/`, `publish.js` sube la lista de adheridas).
- `shared/`: lógica de servidor y cliente (tréboles, ranking, marcas, vehículos, horarios, rutas…). `public/`: la app (HTML/CSS/JS, service worker).
- `config/adheridas.json`: lista oficial de adheridas. Solo cuenta como adherida lo que está en esa lista o lo que marca el usuario; nunca se deduce por la marca.
- `test/`: `node --test`. `scripts/` y `.github/workflows/`: vigías y copias gratis de GitHub Actions (Vigía, Avisos, Avisar si algo falla, Adheridas, Copia de precios).

## Comandos

```
npm start      # datos reales, http://localhost:3000
npm run demo   # datos inventados, sin conexión
npm test       # todos los tests
```

Render (gratuito) despliega cada push a `main` (https://treboles.onrender.com) y a `desarrollo` (https://treboles-pruebas.onrender.com). Render se duerme: la app enseña la última lista guardada mientras despierta.

## Skills del proyecto

- `publicar`: de la rama a la web de verdad (versión, petición, CI, pasar a `main`).
- `revisar-app`: probar como Javi en el móvil y arreglar una cosa. También es la ronda nocturna programada (lunes a sábado).
- Revisiones web: `accessibility`, `performance`, `best-practices` (fuentes en `.claude/skills/FUENTES.md`).

Pendientes, decisiones tomadas y mejoras propuestas: `docs/PENDIENTES.md`.

## Forma de trabajar

1. Antes de construir, resume en 3-5 líneas qué has entendido. Si algo cambia lo que ve el usuario y se puede entender de dos formas, pregunta.
2. Una tarea por sesión. Lo que veas mejorable por el camino va al final como propuesta, sin construirlo.
3. `npm test` en verde antes de dar nada por hecho. Si una prueba falla, arregla la causa, no la prueba. Funciones nuevas con su test.
4. Mira la app en tamaño móvil (390×844) antes de decir que está.
5. Al cerrar, sigue la skill `publicar`: versión en `package.json`, entrada en `shared/changelog.js`, README si cambia una función visible.
6. Termina con un resumen en lenguaje llano: qué hay nuevo, qué tiene que probar Javi en el móvil, qué has decidido sin preguntar y qué queda pendiente.

## Reglas

- **Tréboles: 6 % del día 1 al 5 de cada mes y 3 % el resto; tope de 100 €/día y 300 €/semana.** Porcentajes y topes los cambia solo Javi. `test/candado.test.js` lo vigila: si falla, se deshace el cambio, no el test. Si la web de Club MAPFRE dice otra cosa, se apunta la frase exacta en `docs/PENDIENTES.md` → «Para Javi» y se espera.
- Tras el 31/12/2026 (fin de las condiciones conocidas) la app sigue calculando y enseña «oferta sin confirmar».
- El número grande es siempre el precio de surtidor. Se ordena por el coste real al llegar (con el desplazamiento).
- Nunca «empresa»: «un tercero» (`test/tercero.test.js`).
- Cualquier cambio en `public/`, también solo CSS, sube `VERSION` de `public/sw.js`. Si no, la app instalada sigue con la vieja.
- Antes de añadir una clave a `CLAVES_SYNC`, comprueba qué hace con ella la versión anterior: así se provocó un bucle de recargas en la 1.34. No cambies la sal ni las vueltas de PBKDF2 de `shared/sincronizar.js`.
- Colores: nada de `color: #fff` fijo sobre `var(--accent)` o `var(--company)`, porque falla en oscuro. Usa `--accent-text` y `--company-text`.
- A `main` y `desarrollo` solo se llega por petición (la guardia `.claude/hooks/guardia.mjs` lo frena; si te frena, no la rodees). GitHub solo con `gh api` (`gh pr` no funciona en la nube).
- Botones y zonas que se tocan: 40 px de alto como mínimo (manda sobre lo que digan las skills de fuera).
- Nada que cueste dinero, ni dependencias nuevas, ni servicios de pago.
- Nada de claves ni datos personales en el repo (es público). `ADMIN_KEY` y `GITHUB_TOKEN` van en Render. No se tocan los ajustes de Render ni de GitHub, ni la lista de adheridas a mano: eso es de Javi.
- Sin identificadores de modelo en commits ni en peticiones.
