#!/bin/sh
set -eu
php -r 'exit(PHP_MAJOR_VERSION === 8 && PHP_MINOR_VERSION === 4 ? 0 : 1);'
node -e 'if(process.versions.node.split(".")[0]!=="24") process.exit(1)'
composer install --no-interaction --no-dev --prefer-dist --optimize-autoloader
composer check-platform-reqs --no-dev
# The contract as PHP: reading the YAML in every request keeps a busy server from answering.
php scripts/build-management.php
npm ci --include=dev --include=optional
npm run build
# Laravel Cloud deletes the root node_modules after this script, and the media
# worker needs sharp and resvg at runtime. Keep them beside scripts/variants.mjs,
# where Node looks first. Convert an image away from the root node_modules, so a
# library missing from this list fails the build and not every later upload.
media=$(mktemp -d)
trap 'rm -rf "$media"' EXIT
mkdir "$media/node_modules"
for name in sharp @img @resvg detect-libc semver; do
    cp -R "node_modules/$name" "$media/node_modules/"
done
cp scripts/variants.mjs "$media/"
printf '%s' '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16"><rect width="16" height="16" fill="red"/></svg>' > "$media/source"
node "$media/variants.mjs" "$media/source" svg
test -s "$media/source.320"
rm -rf scripts/node_modules
cp -R "$media/node_modules" scripts/node_modules
# Do not bake secrets.
test -s public/build/manifest.json
test -s public/embed/v1/loader.js
