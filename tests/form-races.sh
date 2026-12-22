#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
source tests/isolated-services.sh
export CACHE_STORE=array
php artisan migrate --no-interaction --quiet
php tests/form-races.php
