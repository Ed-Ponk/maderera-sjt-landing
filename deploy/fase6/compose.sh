#!/usr/bin/env bash
# Ejecutar desde la raíz del checkout previamente revisado.
set -euo pipefail
envfile=/etc/maderera-sjt/web-comercial/runtime.env
files=(-f compose.prod.yml)
case "${1:-}" in
  private) files+=(-f compose.review.yml) ;;
  closed) ;;
  challenge) files+=(-f compose.https.yml) ;;
  review)
    [[ ${SJT_REVIEW_APPROVED:-} == YES ]] || { echo 'Falta aprobación para revisión externa.'; exit 1; }
    files+=(-f compose.https.yml -f compose.review.yml) ;;
  *) echo 'Seleccione private, closed, challenge o review'; exit 64 ;;
esac
shift
exec sudo docker compose --env-file "$envfile" "${files[@]}" "$@"
