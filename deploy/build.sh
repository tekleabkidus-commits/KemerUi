#!/bin/sh
set -eu
php -r 'exit(PHP_MAJOR_VERSION === 8 && PHP_MINOR_VERSION === 4 ? 0 : 1);'
node -e 'if(process.versions.node.split(".")[0]!=="24") process.exit(1)'
composer install --no-interaction --no-dev --prefer-dist --optimize-autoloader
composer check-platform-reqs --no-dev
npm ci --include=dev --include=optional
npm run build
# Retain node_modules, including native optional dependencies. Do not bake secrets.
test -s public/build/manifest.json
test -s public/embed/v1/loader.js
