#!/usr/bin/env bash
set -euo pipefail
read -rp 'Correo autorizado: ' email
read -rsp 'Clave ADMIN, mínimo 15 caracteres y máximo 72 bytes: ' pw; echo
read -rsp 'Confirmar clave: ' confirm; echo
[[ $pw == "$confirm" ]]
printf '%s\n' "$email" "$pw" "$confirm" | sudo -n docker compose \
  --env-file /etc/maderera-sjt/web-comercial/runtime.env -f compose.prod.yml run --rm -T ops admin
