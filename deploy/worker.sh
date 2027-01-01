#!/bin/sh
set -eu
umask 077
# Supervised on a separate, always-on worker instance. Never run in the build.
php artisan cms:media-runtime
exec php artisan queue:work redis --queue=default --sleep=1 --tries=2 --timeout=75 --memory=384
