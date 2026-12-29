#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."
rm -rf dist
mkdir -p dist/server
node scripts/embed.mjs
cp -r drizzle dist/drizzle
echo "Built DevChat"
