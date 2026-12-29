#!/usr/bin/env bash
set -euo pipefail

SITE_URL="${SITE_URL:-https://edu.bigbridz.com}"
API_URL="${API_URL:-https://api.edu.bigbridz.com}"

echo "Checking ${SITE_URL}"
curl -fsSI "${SITE_URL}/" | sed -n '1,15p'
HTML=$(curl -fsSL "${SITE_URL}/")
echo "${HTML}" | grep -q "<app-root"
MAIN_JS=$(echo "${HTML}" | sed -n 's/.*src="\(main-[^"]*\.js\)".*/\1/p' | head -1)
test -n "${MAIN_JS}"
curl -fsSI "${SITE_URL}/${MAIN_JS}" | sed -n '1,10p'
curl -fsSI "${SITE_URL}/login" | sed -n '1,10p'
curl -fsSI "${API_URL}/" | sed -n '1,10p'
echo "Smoke checks completed"
