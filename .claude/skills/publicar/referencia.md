# Git y GitHub desde la nube: lo que se aprendió a golpes

- **`gh pr` no funciona en la nube: solo `gh api` REST.** Los scripts de esta skill ya lo usan.
- **Desde la nube no se pueden borrar ramas**, ni con `gh api` ni con `git push --delete`. No lo intentes. GitHub borra la rama de origen al juntar («Automatically delete head branches», activo desde el 14/12/2026). Las ramas viejas que quedan las borra Javi.
- **`desarrollo` nunca es el origen de una petición.** Al juntar, GitHub la borraría: pasó el 14/12/2026 con la #128, y esa noche no se pudo trabajar. Por eso se usa una rama temporal `promocion-X.Y.Z`, y se junta con `merge` en vez de squash para que `main` y `desarrollo` no se separen. Si un día falta `desarrollo`, no la crees tú: díselo a Javi.
- **Antes de cambiar un ajuste de GitHub**, repasa qué ramas se usan como origen de peticiones. Los ajustes del repositorio, los secretos y los webhooks son de Javi: la guardia los frena.
- **Antes de decir «pendiente de pasar a main»**, mira `git log origin/main..origin/desarrollo`: puede que ya esté pasado.
- **Render gratuito borra `data/` en cada despliegue**: pasar a `main` reinicia la web y pierde la caché. Antes, mira que la web tiene precios (`/api/status`, `ready:true`); `promocionar.sh` lo comprueba.
- **Si la guardia o un permiso frena un commit**, no lo rodees cambiando la configuración de git. Para y díselo a Javi.
- El sitio de pruebas no tiene `ADMIN_KEY`. `ADMIN_KEY` y `GITHUB_TOKEN` están solo en las variables de entorno de Render, nunca en el repositorio.
