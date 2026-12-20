#!/usr/bin/env bash
# Solo para una instalación vacía, Docker rootful sin remapeo.
set -euo pipefail
umask 077
set -C
[[ $(id -u) == 0 && $(uname -m) == x86_64 ]]
base=/var/lib/maderera-sjt/web-comercial
secrets=/etc/maderera-sjt/web-comercial
for dir in "$base" "$secrets"; do
  [[ ! -e $dir && ! -L $dir && $(realpath -m "$dir") == "$dir" ]] ||
    { echo "Destino ocupado o no canónico: $dir"; exit 1; }
done
image=$(sed -n 's/^    image: \(caddy:.*\)$/\1/p' compose.prod.yml)
[[ $image == caddy:2-alpine@sha256:* ]]
docker pull "$image"
read -rsp 'Clave exclusiva de revisión (20–72 caracteres ASCII): ' pass; echo
read -rsp 'Confirmar clave: ' repeat; echo
export LC_ALL=C
[[ $pass == "$repeat" && $pass =~ ^[[:graph:]]{20,72}$ ]]
hash=$(printf '%s\n' "$pass" | docker run --rm -i --user 1000:1000 --network none "$image" caddy hash-password)
unset pass repeat
[[ $hash == '$2'* && ${#hash} == 60 ]]
mkdir -p /var/lib/maderera-sjt /etc/maderera-sjt
mkdir "$base" "$secrets"
install -d -m 700 -o 1000 -g 1000 "$base"/{runtime,runtime/{database,images,images.pending,backups},backups,caddy-data,caddy-config,public-data,public-config}
openssl rand -hex 48 > "$secrets/auth"
openssl rand -hex 32 > "$secrets/hmac"
printf 'review %s\n' "$hash" > "$secrets/gate"
chown 1000:1000 "$secrets"/{auth,hmac,gate}
chmod 400 "$secrets"/{auth,hmac,gate}
install -m 600 deploy/fase6/runtime.example "$secrets/runtime.env"
