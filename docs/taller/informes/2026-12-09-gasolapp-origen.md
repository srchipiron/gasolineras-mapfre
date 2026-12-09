# Investigación · 9/12/2026 · ¿De dónde saca GasolAPP sus precios?

Solo investigación, sin tocar código. GasolAPP queda aparcada (su autor no contesta); esto solo averigua el origen.
Comparé la lista de GasolAPP (`universodrago.com/api/gasolapp/es/stations`, bajada hoy desde la nube con un
`User-Agent` propio, sin saltarme nada: contestó 200 sin problema) con la del Geoportal de Gasolineras
(`docs/taller/informes/2026-12-09-geoportal.md`), todo del mismo momento.

## Conclusión

**GasolAPP no tiene datos propios: son los del Ministerio**, los mismos que enseña su Geoportal y que antes daba la
API del Ministerio que ahora está caída. Lo más probable es que su servidor los baje del Geoportal (o del Ministerio
cuando funciona) cada pocos minutos y los reempaquete en un JSON más pequeño. Es una deducción por las pruebas de
abajo; el autor no lo ha confirmado.

## Pruebas

| Comprobación | Resultado |
|---|---|
| Gasolineras con el mismo `id` en GasolAPP y el Geoportal | 11.296 de 11.550 (las de GasolAPP). **Las 11.296 están en la misma posición** (menos de ~100 m): el `id` es el mismo identificador oficial, no uno inventado |
| Gasolina 95: mismo precio al milésimo | **10.916 iguales y 5 distintos** (99,95 %) |
| Gasóleo A: mismo precio al milésimo | **11.256 iguales y 4 distintos** (99,96 %) |
| Los pocos distintos | Gasolineras que cambiaron el precio **en ese mismo minuto** (el Geoportal las tiene con hora 13:36-13:37 peninsular, y la «foto» de GasolAPP es de las 12:37 UTC = 13:37). Es un desfase de segundos, no otro origen |
| Solo en GasolAPP | 254, casi todas de gas natural (GNC/GNL) o sin precios de gasolina/gasóleo: no las pedí al Geoportal (solo G95 y GOA) |
| Solo en el Geoportal | 601: gasolineras con precio de G95/GOA que GasolAPP no incluye |
| Adheridas de Club MAPFRE (`config/adheridas.json`, 3.340 por `IDEESS`) | 3.316 existen con ese `id` en el Geoportal y 3.329 en GasolAPP |
| Cabeceras de GasolAPP | detrás de Cloudflare (`server: cloudflare`); respuesta cacheada 5 minutos (`max-age=300`); campo `updatedAt` cambia cada pocos minutos (hoy 12:37 UTC) |

Un origen independiente (gasolineras que le comunicaran precios a él) no daría 99,95 % de precios idénticos al
milésimo, ni los mismos ids y posiciones en miles de casos.

## Qué añade GasolAPP sobre el Geoportal

Nada que no se pueda sacar de este: solo viene **más compacto** (2,3 MB con todos los carburantes de golpe, frente a
~11 MB por cada carburante) y en una sola petición. Y, al revés, le falta: dirección completa con municipio por id,
fecha y hora de cada precio, tipo de venta público/restringido y 601 gasolineras.

## Lo que sale de aquí (resumen para decidir)

1. **No perdemos datos al dejar GasolAPP**: la misma información sale del Geoportal.
2. **Resuelve la duda del informe del Geoportal:** el `id` del Geoportal es el `IDEESS` oficial. Prueba: las
   adheridas van por `IDEESS` y 3.316 de 3.340 (99,3 %) aparecen con ese mismo número en el Geoportal; ids al azar
   no darían eso. Las 24 que faltan serán gasolineras cerradas o sin precio hoy.
3. **Recomendación:** si se quita GasolAPP del orden de reservas, sustituirla por el Geoportal
   (`geoportal.js`), con reintentos por el 503 intermitente. Decisión de Javi; no se ha construido nada.

## Cautelas

- Sin confirmación del autor: «lo saca del Ministerio» es una deducción muy sólida, pero no dicha por él.
- No comparé todos los carburantes, solo G95 y GOA (los dos que más se usan): suficiente para el origen.
- En el repo (`server/gasolapp.js`, `PENDIENTES.md`) sigue GasolAPP como reserva; no lo he tocado.
