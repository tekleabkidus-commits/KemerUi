#!/bin/sh
set -eu
php artisan cms:cloud-test --configuration --no-interaction
php artisan migrate --force --no-interaction
php artisan migrate:status --no-interaction
php artisan cms:cloud-test --wiring --no-interaction
