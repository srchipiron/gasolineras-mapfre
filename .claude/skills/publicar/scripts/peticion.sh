#!/usr/bin/env bash
# Sube la rama actual, abre la petición, espera a que GitHub pase las comprobaciones y la junta.
#   bash .claude/skills/publicar/scripts/peticion.sh "Título" cuerpo.md [base=desarrollo] [squash|merge]
# Si alguna comprobación falla, no junta: sale con 1 y dice cuál (arregla la causa, sube y vuelve a llamar).
set -euo pipefail
REPO=srchipiron/gasolineras-mapfre
titulo="$1"; cuerpo="$2"; base="${3:-desarrollo}"; metodo="${4:-squash}"
rama=$(git rev-parse --abbrev-ref HEAD)
case "$rama" in main|desarrollo) echo "Estás en $rama: trabaja en una rama propia." >&2; exit 2;; esac

git push -q -u origin "$rama"
n=$(gh api "repos/$REPO/pulls?head=srchipiron:$rama&state=open" --jq '.[0].number // empty')
if [ -z "$n" ]; then
  n=$(gh api "repos/$REPO/pulls" -f title="$titulo" -f head="$rama" -f base="$base" -F body=@"$cuerpo" --jq .number)
fi
echo "Petición #$n ($rama → $base)"
bash "$(dirname "$0")/esperar-ci.sh" "$(git rev-parse HEAD)"
gh api -X PUT "repos/$REPO/pulls/$n/merge" -f merge_method="$metodo" -f commit_title="$titulo (#$n)" --jq '"Juntada: " + (.merged|tostring)'
