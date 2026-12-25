---
name: publicar
description: Lleva un cambio de Tréboles de tu rama a la web de verdad. Cierra la versión (package.json, sw.js y changelog), abre la petición a desarrollo, espera a GitHub y la junta; después pasa desarrollo a main y comprueba que treboles.onrender.com sirve la versión. Úsala al terminar cualquier cambio y cuando haya que pasar pruebas a la web de verdad.
---

# Publicar un cambio

Camino de un cambio: **tu rama → petición a `desarrollo` (pruebas) → rama `promocion-X.Y.Z` → `main` (la web de verdad)**.
Nadie sube directo a `main` ni a `desarrollo`: la guardia lo frena y no se rodea.

## 1. Antes de empezar a trabajar

```
git fetch origin desarrollo && git checkout -B <rama> origin/desarrollo
```

Rama nueva para cada cambio. Después de juntar una petición, la siguiente se saca otra vez de `origin/desarrollo`.

## 2. Cerrar

1. `npm test` en verde. Si falla, arregla la causa, no la prueba.
2. Si Javi lo va a notar, añade la entrada arriba del todo en `shared/changelog.js`. Escríbela en llano, como las que ya hay, y con la versión siguiente: un arreglo sube el último número, una función nueva el del medio.
3. `node .claude/skills/publicar/scripts/cerrar-version.mjs X.Y.Z`. Pone la versión en `package.json`, sube `VERSION` de `public/sw.js` si el cambio toca `public/` y comprueba que el changelog la tiene.
4. Si cambia algo visible, actualiza el README.
5. Haz el commit. Sin identificadores de modelo y con estos datos de autor: nombre `srchipiron`, email `36317679+srchipiron@users.noreply.github.com`.

## 3. Petición a desarrollo

Escribe el cuerpo en un fichero: qué y por qué, en llano. Después:

```
bash .claude/skills/publicar/scripts/peticion.sh "Título (X.Y.Z)" cuerpo.md
```

El script sube la rama, abre la petición, espera las comprobaciones de GitHub y la junta con squash. Si algo falla, no junta. Arréglalo en un intento; si no lo consigues, deja la petición abierta y dilo.

## 4. Pasar a la web de verdad

```
bash .claude/skills/publicar/scripts/promocionar.sh
```

El script no pasa nada si:
- CI está en rojo en `desarrollo`;
- la web de verdad no tiene precios en ese momento: pasar a `main` reinicia Render y borra su caché.

Si sale bien, espera hasta 15 minutos a que `/api/status` diga la versión. Antes de lanzarlo, comprueba tú:
- **El candado está en verde y no llega nada a medias.** Los porcentajes y topes no se tocan sin Javi.
- **En pruebas (https://treboles-pruebas.onrender.com) se ve bien a 390×844.** Usa la skill `revisar-app`.
  - `promocionar.sh` espera hasta 10 minutos a que pruebas diga la versión de `desarrollo` y avisa si no llega. Si pasa, haz la misma revisión en tu ordenador con datos reales: `git checkout --detach origin/desarrollo` y `npm start` con el proxy de `revisar-app/referencia.md`. Dilo en el resumen.

Si algo se rompe en la web de verdad, deshazlo con otra petición que revierta (`git revert`) y cuéntalo.

## 5. Contarlo

Termina con un resumen para Javi en lenguaje llano, sin jerga:
- qué hay nuevo;
- qué tiene que probar en el móvil;
- qué has decidido sin preguntar;
- qué queda pendiente.

Los detalles de git y GitHub desde la nube (lo que no funciona y por qué) están en `referencia.md`.
