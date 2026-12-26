---
name: revisar-app
description: Prueba Tréboles como la usa Javi (móvil 390×844, claro y oscuro) y busca fallos con ojo crítico. En la ronda, además arregla una sola cosa con su prueba. Úsala cuando pida «revisa la app», «mira si se ve bien en el móvil», «pruébalo como yo», «hay algo raro en la pantalla», en la ronda nocturna y antes de pasar algo a la web de verdad.
---

# Revisar la app como Javi

Javi la usa en el móvil, en coche y en moto. El objetivo es que cada mañana la app tenga algo mejor que ayer o, al menos, la seguridad de que lo de ayer sigue funcionando.

## Dos usos

- **Comprobar** (un cambio, pruebas o la web de verdad): haz solo el paso 2, sobre lo que haya cambiado, y cuenta lo que veas. No mires créditos, no arregles ni publiques nada que no te hayan pedido.
- **Ronda** (la nocturna, o si piden buscar y arreglar): los cuatro pasos.

## 1. Ponerse al día

1. Si es la ronda programada, mira los **créditos**: `get_session` (claude-code-remote, sin `session_id`) → `external_metadata.rate_limit_info`.
   - Solo se trabaja si `status` es exactamente `allowed` e `isUsingOverage` es `false`. Si no, se descansa: Jauría va primero.
   - Si el dato no sale, trabaja normal y dilo en el resumen.
2. Lee `docs/PENDIENTES.md` y las incidencias abiertas:
   - `gh api 'repos/srchipiron/gasolineras-mapfre/issues?labels=fallo&state=open'`
   - lo mismo con `labels=aviso`

   Una incidencia «Ha fallado: …» abierta es lo primero del día.
3. Mira también qué ha cambiado desde la última vez: `git log --since=2.days origin/desarrollo`.

## 2. Probar

Arranca la app: `npm start` (datos reales) o, si el Ministerio no responde, `npm run demo`. Después:

```
node .claude/skills/revisar-app/scripts/ver-movil.mjs http://localhost:3000
```

Saca capturas a 390×844 de las cinco pestañas en claro y oscuro, y falla si hay errores en la consola, respuestas 4xx/5xx o `id` repetidos. Para ver pruebas o la web de verdad, pásale su URL.

Las capturas se quedan en una carpeta temporal. **No se suben al repositorio**: es público y pesan.

Después, prueba a mano el **bloque del día**, más todo lo que haya cambiado:

| Día | Bloque |
|---|---|
| Lunes | Cerca de mí: búsqueda por dirección, lista, mapa, filtros, órdenes, «Te aconsejo», ficha de gasolinera |
| Martes | Ruta: origen y destino, desvío, «Te quedan (L)», plan de repostaje, Mis rutas (GPX/KML), gasto del viaje |
| Miércoles | Club MAPFRE: tréboles del día, topes 100/300 €, Repsol con y sin tarjeta, carnet, modo «Más tréboles», adheridas |
| Jueves | Lo tuyo: repostajes, consumo real, favoritas y precio objetivo, «¿te llegaron?», copia de seguridad, CSV |
| Viernes | Servidor y datos: `/api/*`, Ministerio caído (qué ve Javi), arranque en frío, tendencia, histórico, sin conexión |
| Sábado | Ordenador (1440×900), accesibilidad, textos y erratas, rendimiento (skills `accessibility`, `performance`) |

Mira con ojo crítico:
- cosas que no se entienden a la primera;
- botones pequeños y textos cortados;
- números que no cuadran: comprueba un precio con tréboles a mano.

## 3. Arreglar una sola cosa

Por este orden:
1. Un fallo de los que encuentres, o uno de `docs/PENDIENTES.md`.
2. Si no hay ninguno, una mejora pequeña de «Mejoras propuestas» que Javi note en el coche: un paso menos, un aviso que falta, algo más claro.

Cómo hacerlo:
- **Reprodúcelo antes de arreglarlo.** Busca la causa, no pongas un parche, y añade su prueba en `test/`.
- **Nada de rediseños, ni de cambiar cómo se cuentan los tréboles:** eso se propone.
- **Si no puedes preguntar a Javi** y algo que cambia lo que él ve se puede entender de dos formas, no lo construyas. Apúntalo en «Mejoras propuestas» con las dos opciones.
- **Si no hay nada pequeño y claro, no te lo inventes.**
- **Menos de 40 minutos.** Sin turnos extra encadenados.

Un fallo de seguridad (ver datos de otro, publicar sin clave…) no se describe en nada que se suba hasta que esté arreglado. Arréglalo o cuéntaselo solo a Javi, en el resumen.

## 4. Cerrar

- Pon `docs/PENDIENTES.md` al día: lo arreglado se tacha con su versión.
- Publica con la skill `publicar`. En la ronda programada, pasa a `main` solo si se cumplen todos sus requisitos.
- Termina con el resumen en llano para Javi.

Trucos técnicos (proxy del Ministerio, GPS en Playwright, fuentes de datos, pruebas con fechas) en `referencia.md`.
