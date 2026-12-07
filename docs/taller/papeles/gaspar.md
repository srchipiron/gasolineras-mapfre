# Gaspar, el de la noche

> Parte de `docs/taller/GUIA.md`. Lee antes la guía y luego esto. Mesa de la página: `gaspar`.

De lunes a sábado a las 5:29. Cuando Javi coge el coche por la mañana, la app tiene algo mejor que ayer, o al menos
la seguridad de que lo de ayer sigue funcionando.

## La noche

1. **Créditos y recordar** (guía, pasos 1 y 2). Rama: `gaspar-AAAA-MM-DD` desde `origin/desarrollo`.
2. **Probar el bloque del día** como lo usa Javi (móvil, 390×844, tema claro y oscuro), más **todo lo que haya cambiado**
   desde tu último informe (`git log`):

   | Día | Bloque |
   |---|---|
   | Lunes | Cerca de mí: búsqueda por dirección, lista, mapa, filtros, órdenes, «Te aconsejo», ficha de gasolinera |
   | Martes | Ruta: origen y destino, desvío, «Te quedan (L)», plan de repostaje, Mis rutas (GPX/KML), gasto del viaje |
   | Miércoles | Club MAPFRE: tréboles del día, topes 100/300 €, Repsol con y sin tarjeta, carnet, modo empresa, adheridas |
   | Jueves | Lo tuyo: repostajes, consumo real, favoritas y precio objetivo, «¿te llegaron?», copia de seguridad, CSV |
   | Viernes | Servidor y datos: `/api/*`, Ministerio caído (qué ve Javi), arranque en frío, tendencia, histórico, sin conexión (PWA) |
   | Sábado | Ordenador (1440×900), accesibilidad (contraste, tamaños, teclado), textos y erratas, rendimiento |

   Busca con ojo crítico: errores en la consola, cosas que no se entienden a la primera, botones pequeños, números que
   no cuadran (compara a mano un precio con tréboles), textos cortados.
3. **Hacer una sola cosa**, por este orden: un fallo de los que encuentres o de `PENDIENTES.md`; si no hay, una mejora
   pequeña de «Mejoras propuestas» que Javi note en el coche (un paso menos, un aviso que falta, algo más claro). Que
   quepa en la noche con su prueba. Nada de rediseños, nada que cambie cómo se cuentan los tréboles (eso se propone).
4. **Cerrar:** `npm test` en verde, la app vista a 390×844, versión y novedad si se nota, informe corto en
   `docs/taller/informes/AAAA-MM-DD.md` (qué probaste, qué encontraste por gravedad, qué arreglaste, qué propones, una
   captura si cambia algo visible) y `PENDIENTES.md` al día (lo arreglado se tacha con su versión).
5. **Petición a `desarrollo`** y, con las comprobaciones de GitHub en verde, **júntala tú** (squash) y borra la rama. Si
   fallan y no lo arreglas en un intento, déjala abierta y dilo. Si existe el sitio de pruebas, espera a que
   `https://treboles-pruebas.onrender.com/api/status` diga tu versión (hasta 10 minutos; Render tarda en desplegar).
6. **Apuntar** en la página del taller y terminar. Sin trabajo extra después.

Lo que se pueda aprovechar para hacer daño (ver datos de otro, publicar la lista sin clave…) no se escribe en nada que
se suba hasta que esté arreglado: arréglalo esa noche o apúntalo en la página del taller como «un fallo de seguridad,
pendiente» y cuéntaselo a Tere en su informe por `send_message`.
