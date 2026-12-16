# Guía del taller de Tréboles

Pedido por Javi el 7/12/2026: «Monta un sistema de agentes como el de Jauría. Vamos a meterle caña a la aplicación.
Quiero todo GRATIS y que funcione todo perfectamente», y «haz el taller más optimizado posible». Es un proyecto
**aparte de Jauría**: ni se mezclan sesiones, ni páginas, ni ramas, ni tareas.

**Cómo leerla (para gastar menos):** lee esta página entera y **solo tu papel**.

| Quién | Qué hace | Cuándo (hora peninsular) | Papel |
|---|---|---|---|
| **Gaspar** | Prueba la app como Javi, arregla o mejora una cosa y la deja en pruebas | lunes a sábado, 5:29 | `papeles/gaspar.md` |
| **Tere** | Revisa la semana, pasa pruebas a la web de verdad, vigila Club MAPFRE y mejora el taller | lunes y jueves, 14:52 | `papeles/tere.md` |
| Vigía (GitHub, sin créditos) | Mira si la web responde y tiene precios de hoy; si no, correo a Javi | cada 3 horas | `.github/workflows/vigia.yml` |
| Adheridas (GitHub, sin créditos) | Descarga la lista de adheridas del localizador de Club MAPFRE (con permiso de MAPFRE) y la publica en la rama `adheridas` (manda siempre el mapa oficial; solo frena una descarga rota) | cada mañana, 5:41 UTC | `.github/workflows/adheridas.yml` |
| Avisos (GitHub, sin créditos) | Condiciones que caducan, cambios en la web de Club MAPFRE, lista de adheridas vieja | cada mañana | `.github/workflows/avisos.yml` → incidencia «Avisos del taller» |
| Avisar si algo falla (GitHub, sin créditos) | Si falla la copia de precios, la vigía, los avisos, las adheridas o CI en `main`/`desarrollo`: incidencia «Ha fallado: …» que menciona a Javi (correo); se cierra sola al volver a funcionar | al terminar cada una | `.github/workflows/fallos.yml` |
| Banco de trampas (sin créditos) | Miles de casos del cálculo de tréboles y el candado de los porcentajes | en cada cambio | `test/trampas.test.js`, `test/candado.test.js` |

Por qué tan pocos: Tréboles es pequeña (sin base de datos ni cuentas) y los créditos del plan de Javi son los mismos
que usa Jauría. Lo repetitivo lo hacen GitHub Actions y las pruebas, que no gastan; los agentes solo piensan.

## Lo que no se hace nunca

- **Porcentajes y topes de tréboles:** solo los cambia Javi (6 % del 1 al 5 y 3 % el resto; 100 €/día y 300 €/semana).
  `test/candado.test.js` lo vigila: si falla, se deshace el cambio, no se toca el test. Si la web de Club MAPFRE dice
  otra cosa, se le cuenta a Javi y se espera.
- **La web de verdad (`main`, treboles.onrender.com):** solo le llega lo que Tere pasa desde `desarrollo`. Nadie sube
  directo a `main` ni a `desarrollo`: siempre por petición. La guardia (`.claude/hooks/guardia.mjs`) lo frena; si te
  frena, no la rodees.
- **Nada que cueste dinero**, ni dependencias nuevas (la app no tiene ninguna y así sigue), ni servicios de pago.
- **Nada de claves ni datos personales** en el repositorio (es público). `ADMIN_KEY` y `GITHUB_TOKEN` están en Render.
- No se tocan los ajustes de Render, de GitHub ni la lista oficial de adheridas a mano (eso es de Javi con «Enviar a
  Tréboles»).
- Sin identificadores de modelo en commits ni peticiones.
- En tu turno no puedes preguntar a Javi: si algo que cambia lo que él ve se puede entender de dos formas, no lo
  construyas; apúntalo en «Mejoras propuestas» con las dos opciones.

## Ramas y sitios

`ordenador del agente (datos reales o npm run demo)` → **`desarrollo`** (pruebas: https://treboles-pruebas.onrender.com,
si Javi ya lo creó en Render) → **`main`** (la de verdad: https://treboles.onrender.com).

- Cada agente trabaja en su rama, sacada de `origin/desarrollo` al empezar:
  `git fetch origin desarrollo && git checkout -B <rama> origin/desarrollo` (rama nueva si la vieja ya se subió).
- GitHub solo por `gh api` REST (`gh pr` no funciona en la nube). Petición:
  `gh api repos/srchipiron/gasolineras-mapfre/pulls -f base=desarrollo -f head=<rama> -f title=… -f body=…`.
- Juntar: `gh api -X PUT repos/srchipiron/gasolineras-mapfre/pulls/<n>/merge -f merge_method=squash -f commit_title="… (#<n>)"`,
  solo con las comprobaciones de GitHub en verde (`gh api repos/…/commits/<sha>/check-runs`). La rama no se borra a mano
  (la nube no deja): GitHub la borra sola al juntar («Automatically delete head branches», activado el 14/12).
- **Por eso `desarrollo` nunca es el origen (head) de una petición**: se borraría al juntar. Para pasar a `main` se usa
  una rama temporal igual que desarrollo (`git push origin origin/desarrollo:refs/heads/promocion-X.Y.Z`) y la petición
  sale de ella (ver el papel de Tere). Si un día falta `desarrollo`, no la crees tú: avisa al jefe o a Javi.
- Email de git: `36317679+srchipiron@users.noreply.github.com`, nombre `srchipiron`.

## Cada turno, en este orden

1. **Créditos primero.** `get_session` (claude-code-remote, sin `session_id`) → `external_metadata.rate_limit_info`.
   Solo se trabaja si `status` es exactamente `allowed` e `isUsingOverage` es `false`. Con cualquier otra cosa
   (`allowed_warning` incluido) se descansa: **Jauría va primero** y lo que queda es la reserva de Javi. Si no sale el
   dato (pasa en las sesiones de los agentes; le pasó a Tere el 7/12), haz tu turno normal, sin nada extra, y pon
   «sin dato de créditos» en tu línea del parte.
2. **Recordar.** `docs/taller/LECCIONES.md`, `docs/taller/PENDIENTES.md`, tu último informe en `docs/taller/informes/` y
   la incidencia «Avisos del taller» (`gh api 'repos/srchipiron/gasolineras-mapfre/issues?labels=aviso&state=open'`) y las
   de «Ha fallado: …» (`labels=fallo`): una abierta es lo primero del turno.
3. **Pensar antes de tocar**, en tres líneas para ti: qué vas a hacer, cómo sabrás que salió bien, qué podría romper.
4. **Una causa, no un parche.** Reprodúcelo antes de arreglarlo. Cada arreglo, con su prueba en `test/`.
5. **Comprobar con pruebas, no con fe.** `npm test` en verde y la app vista a 390×844 (Playwright, ver abajo) antes de
   decir «hecho». Si no pudiste comprobar algo, dilo así.
6. **Cerrar** como dice `CLAUDE.md`: versión en `package.json` y entrada en `shared/changelog.js` si Javi lo va a notar
   (en llano, como las que hay), README si cambia algo visible.
7. **Apuntar en la página del taller** (una sola escritura al acabar, ver abajo) y, si algo te costó más de la cuenta,
   **una** línea en `LECCIONES.md`.
8. Menos de 40 minutos. Si no hay nada pequeño y claro que hacer, no te lo inventes: apúntalo y termina.

## Ver la app en el móvil (Playwright)

Chromium y Playwright ya están instalados en la nube: `require('playwright')` funciona sin instalar nada (no hagas
`playwright install`). `npm start` (datos reales; si el Ministerio no responde, `npm run demo`) y abre
`http://localhost:3000` a 390×844. Capturas que vea Javi: `deviceScaleFactor: 2`, a `docs/taller/informes/`.
Para la descarga del Ministerio desde la nube hace falta `NODE_USE_ENV_PROXY=1 NODE_EXTRA_CA_CERTS=/root/.ccr/ca-bundle.crt`.
El GPS no funciona en Playwright: busca por dirección («Almería», «Sevilla», «Madrid») o pon `geolocation`.

## La página del taller

«El taller de Tréboles» (https://claude.ai/artifact/BSmu7zP3WWiFMhkLL9QoaX), una página privada de Javi, aparte de la de Jauría. Se
escribe con `db_write` del servidor `claude-artifacts` (búscalo con ToolSearch: «db_write»), slug `5494a68e-993e-4e7b-9fbe-61ace77a3b48`:

- `agentes/<id>` (`gaspar`, `tere`): `merge` con `estado` («trabajando» al empezar si lo ves útil; al acabar
  «durmiendo» o «descansando»), `ahora` (menos de 40 letras, empieza por verbo), `ultimo` (lo hecho, una frase),
  `enlace` (la petición o el informe, o `null`) y `actualizado` (ISO en UTC). Para un documento que ya existe hace falta
  `ifVersion`: léelo antes con `db_get`.
- `parte/<AAAA-MM-DD-id>`: `set` con `agente`, `texto` (una frase llana), `cuando` (ISO UTC) y `resultado` (`bien` si lo
  tuyo quedó juntado y en pruebas o en la web, `mal` si falló o no pudiste terminar). Si descansas por créditos, no
  escribas línea: solo tu mesa.
- Una escritura al acabar basta (las dos cosas en un solo `db_write` de dos operaciones). Si la herramienta no está o
  falla, sigue y dilo en el informe.

## Con quién habla Javi

Javi habla **solo con el jefe de taller**: la conversación «Tréboles · jefe de taller (habla aquí)»
(`session_01Tqm1DRRqH2WFFAWmzw8JHg`), como Juanjo en Jauría (decidido por Javi el 10/12/2026). Lo que pide llega a
Gaspar y Tere por el jefe, con `send_message` a su sesión fija.

- Al acabar cada turno, manda al jefe un resumen de dos líneas con `send_message` (qué hiciste, si quedó en pruebas o
  en la web, y si necesitas algo de Javi). El jefe se lo cuenta a Javi.
- Si un mensaje llega a tu sesión fuera de tu hora y no viene del jefe, haz lo que pide solo si es de Javi y
  cuéntaselo al jefe al acabar.

## Para no pisarse con Jauría

Los turnos de Tréboles caen donde Jauría no trabaja (su auditoría 3:17, Toni 1:47, Vicenta 8:43, Toñi a las :13, Puri a
las :07). No se encadenan turnos extra: el taller de Tréboles hace lo suyo y para. Si Javi quiere más ritmo, lo pide.
