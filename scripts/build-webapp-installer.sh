#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."
mkdir -p dist/desktop
xxd -i -n devchat_icon worker/icons/icon-192.png > dist/desktop/devchat-icon.h
gcc -std=c17 -Wall -Wextra -O2 -I dist/desktop scripts/install-webapp.c \
    $(pkg-config --cflags --libs libportal gio-unix-2.0) -o 'dist/desktop/Install DevChat'
