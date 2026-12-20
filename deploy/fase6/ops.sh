#!/bin/bash
set -euo pipefail
umask 077
db=/data/database/prod.db
[[ $DATABASE_URL == file:$db && $SJT_DATA_ROOT == /data && $IMAGES_ROOT == /data/images ]]
for dir in /data /data/database /data/images /data/images.pending; do
  [[ -d $dir && ! -L $dir && $(stat -c %u:%a "$dir") == "$(id -u):700" ]]
done
[[ $(stat -c %d /data/images) == "$(stat -c %d /data/images.pending)" ]]
prisma=node_modules/.bin/prisma
check_file() {
  [[ -f $db && ! -L $db && -s $db && $(stat -c %u:%a:%h "$db") == "$(id -u):600:1" ]]
  node --import tsx -e 'require("./src/shared/lib/storage.ts").storagePaths()'
}
verify() {
  check_file
  "$prisma" migrate status
  "$prisma" migrate diff --from-schema-datasource prisma/schema.prisma --to-schema-datamodel prisma/schema.prisma --exit-code
  [[ $(sqlite3 -readonly "$db" 'PRAGMA integrity_check;') == ok ]]
  local fk
  fk=$(sqlite3 -readonly "$db" 'PRAGMA foreign_key_check;')
  [[ -z $fk ]]
  sqlite3 -readonly "$db" 'SELECT count(*) AS migraciones FROM _prisma_migrations WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL;'
}
case "${1:-}" in
  init)
    entries=$(ls -A /data/database)
    [[ -z $entries ]] || { echo 'Directorio de base ocupado'; exit 1; }
    (set -C; : > "$db")
    "$prisma" migrate deploy
    verify
    [[ $(sqlite3 -readonly "$db" 'SELECT (SELECT count(*) FROM usuarios)+(SELECT count(*) FROM contactos)+(SELECT count(*) FROM productos);') == 0 ]]
    ;;
  verify) verify ;;
  migrate) check_file; "$prisma" migrate deploy; verify ;;
  admin) verify; exec node --import tsx deploy/fase6/admin.ts ;;
  backup|dry-run)
    check_file
    export BACKUP_HMAC_KEY="$(cat /run/secrets/hmac)"
    if [[ $1 == dry-run ]]; then exec bash scripts/backup-db.sh --dry-run; fi
    exec bash scripts/backup-db.sh ;;
  *) exit 64 ;;
esac
