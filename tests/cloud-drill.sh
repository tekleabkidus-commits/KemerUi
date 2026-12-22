#!/usr/bin/env bash
# Exercise the Cloud commands with a synthetic TLS bucket, never a retained installation.
set -euo pipefail
cd "$(dirname "$0")/.."
source tests/isolated-services.sh
umask 077
export AWS_ACCESS_KEY_ID=synthetic AWS_SECRET_ACCESS_KEY=synthetic AWS_DEFAULT_REGION=us-east-1
export AWS_BUCKET=kemer-drill AWS_USE_PATH_STYLE_ENDPOINT=true FILESYSTEM_DISK=s3
export APP_ENV=staging APP_URL=https://studio.example.org CMS_HOSTED_TEST=true SESSION_DRIVER=database
export SESSION_SECURE_COOKIE=true REDIS_QUEUE=default REDIS_QUEUE_RETRY_AFTER=90 REDIS_CACHE_DB=0
export CMS_EVENTS_ENABLED=false CMS_FORMS_ENABLED=false CMS_PURGE_URL= CMS_PROVIDER_ENDPOINTS=
export APP_KEY="base64:$(openssl rand -base64 32)"
openssl req -x509 -newkey rsa:2048 -nodes -days 1 -subj /CN=127.0.0.1 -addext subjectAltName=IP:127.0.0.1 \
    -keyout "$KEMER_DRILL/key" -out "$KEMER_DRILL/cert" 2>/dev/null
export PHP_INI_SCAN_DIR="$KEMER_DRILL"
printf 'curl.cainfo=%s/cert\nopenssl.cafile=%s/cert\n' "$KEMER_DRILL" "$KEMER_DRILL" > "$KEMER_DRILL/tls.ini"
PYTHONPATH="$PWD/.runtime/s3mock" python3 - >"$KEMER_DRILL/port" 2>"$KEMER_DRILL/store.log" <<'PY' &
import os,boto3
from moto import mock_aws
from moto.server import DomainDispatcherApplication, create_backend_app
from werkzeug.serving import make_server
root = os.environ['KEMER_DRILL']
with mock_aws():
    boto3.client('s3').create_bucket(Bucket='kemer-drill')
    with make_server('127.0.0.1',0,DomainDispatcherApplication(create_backend_app),threaded=True,
                     ssl_context=(root+'/cert',root+'/key')) as server:
        print(server.server_port,flush=True)
        server.serve_forever()
PY
store=$!
finish() {
    for pid in "${scheduler:-}" "${worker:-}" "$store"; do
        if [[ -n "$pid" ]]; then kill "$pid" 2>/dev/null || true; wait "$pid" || true; fi
    done
    cleanup
}
trap finish EXIT
for attempt in {1..120}; do
    [[ -s "$KEMER_DRILL/port" ]] && break
    kill -0 "$store"
    sleep 0.1
done
port=$(cat "$KEMER_DRILL/port")
[[ "$port" =~ ^[0-9]+$ ]]
export AWS_ENDPOINT="https://127.0.0.1:$port"
bash deploy/migrate.sh
export CMS_OWNER_VERIFIER="$(php -r 'echo base64_encode(password_hash(bin2hex(random_bytes(24)),PASSWORD_BCRYPT,["cost"=>12]));')"
php artisan cms:first-owner "$APP_URL" owner@example.org Synthetic --no-interaction
if php artisan cms:first-owner "$APP_URL" second@example.org Second --no-interaction; then exit 1; fi
unset CMS_OWNER_VERIFIER
if php artisan cms:cloud-test --status; then exit 1; fi
sh deploy/worker.sh >"$KEMER_DRILL/worker.log" 2>&1 &
worker=$!
php artisan schedule:work >"$KEMER_DRILL/scheduler.log" 2>&1 &
scheduler=$!
php tests/cloud-cycle.php
for cycle in 1 2; do
    sleep 65
    kill -0 "$scheduler" "$worker"
    php artisan cms:cloud-test
    if [[ "$cycle" == 1 ]]; then
        kill -TERM "$worker"
        wait "$worker" || true
        worker=
        bash deploy/migrate.sh
        sh deploy/worker.sh >>"$KEMER_DRILL/worker.log" 2>&1 &
        worker=$!
        php tests/cloud-cycle.php
    fi
done
