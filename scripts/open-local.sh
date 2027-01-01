#!/usr/bin/env bash
# Open DevChat on Linux, starting a loopback-only server for this session if needed.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."
unit=devchat-local-preview.service
url=http://localhost:3000/

fail() {
  printf '%s\n' "$1" >&2
  if command -v notify-send >/dev/null; then notify-send "DevChat Local" "$1" || true; fi
  exit 1
}

if ! systemctl --user is-active --quiet "$unit"; then
  if curl --noproxy '*' --silent --max-time 1 --output /dev/null "$url"; then
    fail "Port 3000 is in use. Close the other server before opening DevChat Local."
  fi
  bash scripts/build.sh || fail "DevChat could not build. Check your Node.js installation."
  systemd-run --user --collect --unit="$unit" --working-directory="$PWD" \
    --setenv=PORT=3000 "$(command -v node)" scripts/dev.mjs ||
    fail "Could not start the local DevChat service."
fi

for _ in {1..60}; do
  if curl --noproxy '*' --silent --fail --max-time 1 "${url}api/config" | grep -q '"accountsReady":true' &&
     systemctl --user is-active --quiet "$unit"; then
    if [[ ${1:-} == --start-only ]]; then
      printf 'DevChat ready at %s\n' "$url"
      exit 0
    fi
    exec xdg-open "$url"
  fi
  sleep 0.15
done
fail "Local startup failed. Check journalctl --user -u $unit for details."
