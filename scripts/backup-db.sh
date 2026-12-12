#!/usr/bin/env bash
set -euo pipefail
umask 077
cd -- "$(dirname -- "$0")/.."
exec node --import tsx scripts/backup.ts "$@"
