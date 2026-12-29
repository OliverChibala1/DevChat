#!/usr/bin/env bash
set -euo pipefail
umask 077
cd "$(dirname "${BASH_SOURCE[0]}")/.."
mkdir -p backups
stamp="$(date -u +%Y%m%dT%H%M%SZ)"
npx --yes wrangler@4 d1 export devchat --remote --output "backups/devchat-$stamp.sql"
printf 'Database export: backups/devchat-%s.sql. Keep encrypted and separate from Git. Media objects need a separate backup.\n' "$stamp"
