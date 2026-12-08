# Pendientes del taller de Tréboles

Lista viva. Lo arreglado se tacha con su versión; lo que deja de tener sentido se quita. Por gravedad.

## Para Javi

Lo que solo puede hacer Javi. Los agentes apuntan aquí una frase cuando necesitan algo suyo.

- **Pedir al autor de GasolAPP que deje pasar a nuestro servidor.** Desde Render, `universodrago.com/api/gasolapp/es/stations` responde
  **403** (lo bloquea su protección, de Cloudflare, para servidores como el nuestro; desde otros sitios sí contesta). Hay que
  decirle: «Mi servidor está en Render (treboles.onrender.com) y recibe un 403; ¿puedes dejarlo pasar o darme una cabecera o
  clave para identificarme?». Nosotros mandamos `User-Agent: treboles-app (+https://treboles.onrender.com)`. No se intenta saltar
  esa protección. Hasta entonces, GasolAPP no sirve de reserva en la web real (solo en local) y sin el Ministerio no hay precios.

- **Las condiciones de tréboles de la app caducan el 31/12/2026.** La web de Club MAPFRE todavía dice «válida hasta el
  31 de diciembre de 2026» (7/12). Cuando publiquen las de 2027, Tere te dirá qué cambia; tú lo confirmas.
- **«Publicar para todos» no funciona en la web** (7/12: `/api/status` dice `canPublish: false`): en Render, servicio
  `treboles` → Environment, falta `ADMIN_KEY` (y `GITHUB_TOKEN` para que se guarde en el repositorio). Solo si quieres
  usarlo; la lista empaquetada en la app funciona igual.
- **Correo si algo falla:** GitHub → tu foto → Settings → Notifications → Actions → «Send notifications for failed
  workflows only».
- **Que GitHub borre solo las ramas juntadas** (los agentes no pueden borrarlas desde la nube): repositorio →
  Settings → General → «Automatically delete head branches». Y borrar a mano la rama `taller-autonomo`, que ya está juntada.
- La lista de adheridas es del 19/11/2026: actualizarla con «Enviar a Tréboles» antes de mediados de enero.

## Errores abiertos

- **Dependemos del servidor de GasolAPP si el Ministerio cae** (1.19.0/1.20.0): es una API suya sin documentar, con permiso de su autor
  (7/12/2026, por mensaje a Javi). Es el último recurso: el orden es Ministerio → copia de GitHub (si es de menos de 24 h) → GasolAPP → copia vieja. Si algún día
  cambia, la app lo detecta y no la usa. Pedir al autor, si se puede, que avise cuando vaya a cambiar el formato.

- **El Ministerio no publicaba precios el 7/12 (503 durante horas).** Resuelto en la 1.18.0 con la copia en GitHub (rama `datos`) y el aviso arriba. Comprobar tras pasar a la web: que el trabajo «Copia de precios» haya creado la rama `datos` en cuanto el Ministerio responda.

## Mejoras propuestas (decide Javi o se hacen cuando toque)

- ~~Plan de repostaje: botones y hora de salida pequeños~~ (1.20.3). Queda revisar los `.btn.small` de «Mis rutas» (Planificar, ⇄, 🗑), de 30 px.
- Avisar dentro de la app cuando las condiciones de tréboles han caducado (hoy la app sigue calculando con las viejas
  sin decirlo claro).
- Fase 2 (pedido por Javi el 6/12): que Jauría pueda leer los precios. Un fichero con versión (`v1`) que GitHub Actions
  calcule cada 30 minutos y publique en GitHub Pages, para no depender de que Render esté despierto.
- `render.yaml` en el repositorio para que la configuración de Render (web y pruebas) quede escrita.
