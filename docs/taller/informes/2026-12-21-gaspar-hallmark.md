# Auditoría con Hallmark · Gaspar · 20/12/2026 (informe del 21/12)

Encargo de Javi por el jefe: pasar el comprobador de la skill **Hallmark** (`github.com/Nutlope/hallmark`) a Tréboles, **solo como auditoría**, y arreglar lo pequeño y seguro. Versión auditada: 1.45.0 (`desarrollo`); arreglos en 1.45.1.

## Cómo se hizo (y límites)
- Clonada fuera del repo (`/home/user/nutlope/hallmark`); no se instaló ni se copió nada suyo a `.claude/` ni al repo. Sin dependencias, sin `TOGETHER_API_KEY`.
- Antes de ejecutar `sloplint.mjs` se leyó: solo lee ficheros, no usa red ni lanza procesos propios (el modo `--render` solo abre un navegador con `puppeteer-core`) y escribe `.hallmark/` en el directorio donde se lanza (una carpeta temporal mía, no el repo).
- `sloplint.mjs` estático sobre `public/index.html` + `public/css/app.css` (`--scope app --genre modern-minimal`). **`--render` no se pudo pasar**: pide `puppeteer-core` (ni está ni se instala; sin dependencias nuevas). Lo que haría el modo render se comprobó a mano con Playwright (ya instalado): foco con teclado en las cinco pestañas (Cerca, Ruta, Favoritas, Repostajes, Ajustes), desborde horizontal, textos cortados y contraste real calculado en el navegador, a 375 px y 1440 px, tema claro y oscuro, también la presentación nueva de 1.45.0.
- **La web real** (`treboles.onrender.com`, responde 200): no se pasó por el comprobador porque el modo estático no admite URL y el render no está. Es el mismo CSS que `desarrollo`.
- El CSS de Leaflet (`public/vendor/`) es de terceros: sus 45 FAIL / 23 REFLEX / 1 WARN no se cuentan ni se tocan.

## Resultado
Primera pasada (1.44.0): 384 FAIL · 195 REFLEX · 21 WARN. Pasada final (1.45.1, ya con la presentación nueva de 1.45.0 y mis arreglos): 383 FAIL · 200 REFLEX · 20 WARN; mis arreglos quitan 2 literales `#fff` (norma 48) y 1 WARN de contraste, y la presentación suma 1 `100vw`, 5 espaciados fuera de la escala de 4 px y el aviso de `text-wrap`. Casi todo son normas que se ignoran a propósito (abajo); lo que importa es el «Floor» que pidió el jefe:

| Pedido | Estado |
|---|---|
| `:focus-visible` en todo lo que se toca | 1 hallazgo, **arreglado** (desplegable dentro de un chip). Resto: ~160 elementos por pestaña recorridos con Tab, con indicador. |
| Contraste | 2 hallazgos reales en tema oscuro, **arreglados**. El gris `--muted` ya se arregló el 19/12 (1.39.2). |
| `prefers-reduced-motion` | La animación decorativa va dentro de `no-preference`. Solo el giro del indicador de «cargando» (`spin`) no lo respeta: es funcional, se deja. |
| Desbordes horizontales | Ninguno en ninguna pestaña, tamaño ni tema. `width: 100vw` en `.card-dialog` y `dialog.sheet`: sin efecto en móvil; ver propuestas. |
| Textos cortados | 1 hallazgo, **arreglado** («La más barata de cada marca»). |
| `transition: all`, animar `width/height/top/left` | Ninguno. |
| Tokens de color sueltos | 356 literales fuera de tokens; solo 2 causaban fallo real en oscuro (los de contraste de arriba). El resto, sin efecto visible: se deja. |

## Hallazgos
| Página | Qué pasa | Qué hago |
|---|---|---|
| Cerca (modo modo «Más tréboles») | **Tema oscuro:** «Modo «Más tréboles»» seleccionado era `#fff` sobre `#93a8ff`: contraste **2,26:1**. | **Arreglado**: token `--company-text` (claro `#fff`, oscuro `#0b1230`): 6,56 y 8,12:1. |
| Ruta (plan de repostaje) | **Tema oscuro:** botón «Seguir» activo (`.btn.following`) era `#fff` sobre el verde claro `#5fd68f`: **1,83:1**. | **Arreglado**: usa `--accent-text` (10,1:1 en oscuro). |
| Cerca (filtros) | **Teclado:** el desplegable «Todas las adheridas» recibía el foco sin mostrar nada (la regla de foco la pisaba `input:focus` y `.chip.vehicle select` quitaba la sombra). | **Arreglado**: `.chip:has(select:focus-visible)` y el anillo va hacia dentro (la fila de chips recortaba por arriba y abajo, también el de los otros chips). |
| Cerca («La más barata de cada marca», 375 px) | «4 gasolineras · la más barata a 9,2 …»: la **distancia se cortaba** con «…» (14 de 14 filas). | **Arreglado**: la línea pasa de línea con `text-wrap: balance` (0 cortes a 375 y 320 px). |
| Todas | Contraste del gris de textos secundarios (4,45:1). | Ya arreglado el 19/12 (1.39.2). |
| Presentación de 1.45.0 | Contraste, botones de 44 px, sin desborde, foco primero en el título del cuadro. | Sin hallazgos. |
| Ajustes | El campo nativo de importar HAR/JSON (`#import-file`) no pude comprobarlo con teclado (Playwright cayó en otro botón). Uso técnico. | **Sin verificar**: lo anoto. |

## Propuestas (no construidas; cambian lo que ve Javi o hay dos lecturas)
1. **`:active` en botones** (norma 26b): no hay estado de «pulsado»; en el coche no se nota si se ha tocado. Opción A: bajar un poco la opacidad al pulsar. Opción B: encogerlo un 2 %.
2. **Deshabilitado solo por opacidad** (39a, `.btn:disabled`): no se distingue de «apagado por estilo». Opción A: gris sin color de acento. Opción B: dejarlo (el atributo `disabled` ya lo bloquea).
3. **`100vw` en `.card-dialog`, `dialog.sheet` y `dialog.bienvenida`** (34): en escritorio con barra de desplazamiento clásica podrían pasarse unos 15 px. Cambiar a `100%`; sin efecto en móvil, lo propongo para probarlo en Windows.
4. **Dos `position: sticky; top: 0`** (56: `.tabs` y `.sheet-head` en la ficha): no se pisan hoy (contextos distintos), solo si cambia la estructura.
5. **Título y lema de la cabecera sobre el degradado verde**: el comprobador no calcula contraste sobre degradados; que lo mire una persona (lima `#c6f067` y blanco al 75 %).
6. **`text-wrap: balance` en títulos** (F3): mejora visual pequeña; Javi decide.

## Normas de Hallmark que se ignoran a propósito (Tréboles es una app de coche, no una web de presentación)
- **30a / norma 11 — emojis como iconos** (🍀 💶 ⛽ 📍): son la identidad y el icono más rápido de leer en marcha.
- **67 / 9 — etiquetas en mayúsculas separadas** («TE ACONSEJO», «CARBURANTE»): señalan el tipo de dato de un vistazo.
- **63 / 10 — datos unidos con « · »** («7,3 km · 11 min»): caben en una línea en el móvil.
- **20 / 15 — sello Hallmark en la primera línea del CSS**: no usamos la skill para construir.
- **48 (el resto de los 356) — colores literales**: sin efecto visible; solo se tokenizaron los dos que fallaban en oscuro.
- **24b — escala de 4 px** (190 avisos): espaciados heredados que funcionan; tocarlos es un rediseño.
- **38iii — palabra de color en un título** (marca «Tréboles» en lima): es el logotipo.
- **3 — franja lateral de color** (`border-left`), **F7 — mismo contenedor en muchas tarjetas**, **29 — vidrio esmerilado** (fondo del cuadro), **F4 — dos botones rellenos en la cabecera** (carnet y actualizar), **12 — rebote en el logotipo de la presentación**: decisiones de estilo, no fallos.
- **58 y las de hero/portada** (80 palabras por pantalla, titular visible a 1280×800, contenedor capado): la app es una herramienta con listas, no una portada.
- **«Un solo tema/estética»**: Tréboles tiene claro y oscuro a propósito.

## Pruebas y cierre
`test/contraste.test.js` (nuevas, fallan con el CSS anterior y pasan con el nuevo): pares texto/fondo ≥ 4,5:1 del acento y del azul de «Más tréboles» en los tres bloques de tema; botones sin `#fff` fijo; foco del desplegable; distancia que pasa de línea. `npm test` 321/321. `public/sw.js` sube a v78 para que llegue a las apps instaladas.

Capturas: `2026-12-21-hallmark-foco-desplegable.png` (anillo del desplegable), `2026-12-21-hallmark-marcas.png` (distancia visible a 375 px).
