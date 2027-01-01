#!/usr/bin/env bash
# Fresh synthetic source and separate restore in a disposable cluster.
set -euo pipefail
umask 077
cd "$(dirname "$0")/.."
source tests/isolated-services.sh
export APP_KEY="base64:$(openssl rand -base64 32)"
export DRILL_SAMPLE="$(openssl rand -hex 24)"
export CMS_FORMS_ENABLED=false CMS_EVENTS_ENABLED=false CMS_PURGE_URL=
php artisan migrate --no-interaction --quiet
php tests/encrypted-restore.php seed
docker exec "$database" pg_dump -U postgres -Fc kemer_drill > "$KEMER_DRILL/backup"
cp -R "$KEMER_DRILL/source" "$KEMER_DRILL/copy"
docker exec "$database" createdb -U postgres kemer_copy
docker exec -i "$database" pg_restore --exit-on-error --no-owner --no-privileges -U postgres -d kemer_copy < "$KEMER_DRILL/backup"
export DB_DATABASE=kemer_copy
php artisan migrate:status | grep -E '00001[012]_.*Ran'
php artisan cms:audit-placements
php tests/encrypted-restore.php verify
