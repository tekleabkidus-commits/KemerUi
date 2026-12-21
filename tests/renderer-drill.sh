#!/usr/bin/env bash
# Extract only the public checkpoint. No checkout changes or retained services.
set -euo pipefail
cd "$(dirname "$0")/.."
source tests/isolated-services.sh
old=eaf7e52b4a1e30d0080f42edcadb5f290db90ec0
prior="$KEMER_DRILL/prior"
mkdir "$prior"
git archive "$old" | tar -x -C "$prior"
cmp composer.lock "$prior/composer.lock"
cmp package-lock.json "$prior/package-lock.json"
cp -a vendor "$prior/vendor"
ln -s "$PWD/node_modules" "$prior/node_modules"
export LARAVEL_STORAGE_PATH="$prior/storage" APP_ENV=local APP_URL=http://127.0.0.1
# Only the newly created empty drill database and storage use this ephemeral key.
APP_KEY="base64:$(openssl rand -base64 32)"
export APP_KEY
(cd "$prior" && php artisan migrate --no-interaction --quiet && npm run build > "$KEMER_DRILL/old-build.log" 2>&1)
node tests/renderer-drill.mjs "$prior"
