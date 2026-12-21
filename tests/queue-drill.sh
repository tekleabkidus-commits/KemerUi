#!/usr/bin/env bash
# Disposable loopback services. Do not use retained databases or queues.
set -euo pipefail
cd "$(dirname "$0")/.."
[[ "${KEMER_TEST_LOCAL:-}" == yes && ! -e bootstrap/cache/config.php ]]
export APP_ENV=testing APP_DEBUG=false DB_CONNECTION=pgsql DB_HOST=127.0.0.1 DB_DATABASE=kemer_drill DB_USERNAME=postgres
export DB_URL= REDIS_URL= REDIS_HOST=127.0.0.1 REDIS_PASSWORD=null REDIS_CLIENT=predis
export SESSION_DRIVER=array CACHE_STORE=redis QUEUE_CONNECTION=redis REDIS_QUEUE=drill REDIS_QUEUE_RETRY_AFTER=6 FILESYSTEM_DISK=local
export MAIL_MAILER=array
DB_PASSWORD=$(openssl rand -hex 24)
export DB_PASSWORD POSTGRES_PASSWORD="$DB_PASSWORD"
mkdir -p .runtime
KEMER_DRILL=$(mktemp -d "$PWD/.runtime/drill.XXXXXXXX")
export KEMER_DRILL TMPDIR="$KEMER_DRILL"
cleanup() {
    if [[ -n "${cache:-}" ]]; then docker stop -t 1 "$cache" >/dev/null; fi
    if [[ -n "${database:-}" ]]; then docker stop -t 1 "$database" >/dev/null; fi
}
trap cleanup EXIT
database=$(docker run --rm -d -e POSTGRES_PASSWORD -e POSTGRES_DB=kemer_drill -p 127.0.0.1::5432 postgres:17-alpine)
cache=$(docker run --rm -d -p 127.0.0.1::6379 redis:7-alpine)
DB_PORT=$(docker port "$database" 5432/tcp | cut -d: -f2)
REDIS_PORT=$(docker port "$cache" 6379/tcp | cut -d: -f2)
export DB_PORT REDIS_PORT
[[ "$DB_PORT" =~ ^[0-9]+$ && "$REDIS_PORT" =~ ^[0-9]+$ && "$DB_PORT" != 5432 && "$REDIS_PORT" != 6379 ]]
for attempt in {1..60}; do
    if docker exec "$database" pg_isready -h 127.0.0.1 -U postgres -d kemer_drill >/dev/null && docker exec "$cache" redis-cli ping | grep -qx PONG; then break; fi
    sleep 1
done
php artisan migrate --no-interaction --quiet
php tests/queue-drill.php
