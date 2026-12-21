#!/usr/bin/env bash
# Disposable loopback services. Do not use retained databases or queues.
set -euo pipefail
cd "$(dirname "$0")/.."
source tests/isolated-services.sh
php artisan migrate --no-interaction --quiet
php tests/queue-drill.php
