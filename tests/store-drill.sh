#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
source tests/isolated-services.sh
export AWS_ACCESS_KEY_ID=synthetic AWS_SECRET_ACCESS_KEY=synthetic AWS_DEFAULT_REGION=us-east-1
export AWS_BUCKET=kemer-drill AWS_USE_PATH_STYLE_ENDPOINT=true FILESYSTEM_DISK=s3
PYTHONPATH="$PWD/.runtime/s3mock" python3 tests/fault-store.py >"$KEMER_DRILL/port" 2>"$KEMER_DRILL/store.log" &
store=$!
trap 'kill "$store" 2>/dev/null || true; cleanup' EXIT
for attempt in {1..100}; do
    [[ -s "$KEMER_DRILL/port" ]] && break
    kill -0 "$store"
    sleep 0.1
done
port=$(cat "$KEMER_DRILL/port")
[[ "$port" =~ ^[0-9]+$ ]]
export AWS_ENDPOINT="http://127.0.0.1:$port" CMS_PURGE_URL="http://127.0.0.1:$port/purge"
php artisan migrate --no-interaction --quiet
php artisan migrate:status | grep -E '00001[012]_.*Ran' | awk 'END {exit NR != 3}'
php artisan cms:audit-placements
php tests/store-drill.php
