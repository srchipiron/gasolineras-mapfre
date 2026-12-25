#!/usr/bin/env bash
# Espera a que acaben las comprobaciones de GitHub de un commit (hasta ~15 min). Sale con 1 si alguna falla.
#   bash .claude/skills/publicar/scripts/esperar-ci.sh <sha>
set -euo pipefail
REPO=srchipiron/gasolineras-mapfre
sha="$1"
sleep 20
for _ in $(seq 1 45); do
  r=$(gh api "repos/$REPO/commits/$sha/check-runs" --jq '[.check_runs[] | .name + "=" + .status + ":" + (.conclusion // "")] | join(" ")')
  if [ -n "$r" ] && ! grep -q "queued\|in_progress" <<<"$r"; then
    echo "Comprobaciones: $r"
    if grep -qE ":(failure|cancelled|timed_out|action_required)" <<<"$r"; then echo "Alguna comprobación ha fallado." >&2; exit 1; fi
    exit 0
  fi
  sleep 20
done
echo "Las comprobaciones no han terminado en 15 minutos." >&2; exit 1
