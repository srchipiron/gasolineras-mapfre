#!/usr/bin/env bash
# Pasa desarrollo (pruebas) a main (la web de verdad) y espera a que treboles.onrender.com sirva la versión.
#   bash .claude/skills/publicar/scripts/promocionar.sh
# Nunca pide desde `desarrollo` (GitHub borra la rama de origen al juntar): usa una rama temporal promocion-X.Y.Z.
set -euo pipefail
REPO=srchipiron/gasolineras-mapfre
DIR="$(dirname "$0")"
git fetch -q origin main desarrollo
if [ -z "$(git log --oneline origin/main..origin/desarrollo)" ]; then echo "main ya tiene todo lo de desarrollo: nada que pasar."; exit 0; fi
version=$(git show origin/desarrollo:package.json | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>console.log(JSON.parse(s).version))')
echo "Pasa a main la $version:"; git log --oneline origin/main..origin/desarrollo | grep -v "^[0-9a-f]* Merge" | sed 's/^/  /'

bash "$DIR/esperar-ci.sh" "$(git rev-parse origin/desarrollo)"
estado=$(curl -s -m 90 https://treboles.onrender.com/api/status || true)
grep -q '"ready":true' <<<"$estado" || { echo "La web de verdad no tiene precios ahora mismo: pasar a main la reinicia y pierde su caché. Espera." >&2; exit 1; }
# El sitio de pruebas despliega cada push a desarrollo: tiene que decir esta versión (Render tarda unos minutos).
pruebas=""
for _ in $(seq 1 20); do
  pruebas=$(curl -s -m 90 https://treboles-pruebas.onrender.com/api/status | grep -o '"version":"[^"]*"' || true)
  [ "$pruebas" = "\"version\":\"$version\"" ] && break
  sleep 30
done
if [ "$pruebas" = "\"version\":\"$version\"" ]; then
  echo "Sitio de pruebas: ya tiene la $version ✓"
else
  echo "AVISO: el sitio de pruebas dice ${pruebas:-nada} y no la $version tras 10 minutos. Mira en Render que siga la rama desarrollo con Auto-Deploy, y revisa en local con datos reales (skill publicar)." >&2
fi

rama="promocion-$version"
git push -q origin "origin/desarrollo:refs/heads/$rama"
cuerpo=$(mktemp)
{ echo "Pasa a la web de verdad lo que ya está en pruebas:"; echo; git log --pretty='- %s' origin/main..origin/desarrollo | grep -v "^- Merge"; } > "$cuerpo"
n=$(gh api "repos/$REPO/pulls" -f title="Versión $version" -f head="$rama" -f base=main -F body=@"$cuerpo" --jq .number)
echo "Petición #$n ($rama → main)"
bash "$DIR/esperar-ci.sh" "$(git rev-parse origin/desarrollo)"
gh api -X PUT "repos/$REPO/pulls/$n/merge" -f merge_method=merge --jq '"Juntada: " + (.merged|tostring)'
for _ in $(seq 1 36); do
  v=$(curl -s -m 60 https://treboles.onrender.com/api/status | grep -o '"version":"[^"]*"' || true)
  [ "$v" = "\"version\":\"$version\"" ] && { echo "treboles.onrender.com ya sirve la $version ✓"; exit 0; }
  sleep 25
done
echo "La web no dice la $version tras 15 minutos: mira el despliegue de Render." >&2; exit 1
