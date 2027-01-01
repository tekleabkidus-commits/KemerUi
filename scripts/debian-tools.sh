#!/usr/bin/env bash
# Optional user-local PHP runtime for an unprivileged Debian 13 amd64 cloud checkout.
set -euo pipefail
umask 077
cd "$(dirname "$0")/.."
root="$PWD/.runtime"
mkdir -p "$root/apt/lists/partial" "$root/apt/archives/partial"
cd "$root"
echo 'deb https://deb.debian.org/debian trixie main' > apt/sources.list
apt_local() {
  apt-get -o Dir::Etc::sourcelist="$root/apt/sources.list" -o Dir::Etc::sourceparts=- -o Dir::State::Lists="$root/apt/lists" -o Dir::Cache="$root/apt" -o Acquire::Languages=none -o Debug::NoLocking=1 "$@"
}
apt_local update
apt_local --download-only -y --no-install-recommends install php8.4-{cli,mbstring,xml,pgsql,curl,gd,zip,intl}
for deb in apt/archives/*.deb; do dpkg-deb -x "$deb" .; done
test -x usr/bin/php8.4
ln -sf php8.4 usr/bin/php
{
  echo "extension_dir=$root/usr/lib/php/20240924"
  for m in ctype curl dom exif fileinfo gd iconv intl mbstring pdo pdo_pgsql pgsql phar posix simplexml sockets tokenizer xml xmlreader xmlwriter zip; do echo "extension=$m"; done
  echo 'upload_max_filesize=101M'
  echo 'post_max_size=105M'
} >php.ini
curl -fsSL https://github.com/composer/composer/releases/download/2.11.4/composer.phar -o composer.phar
echo "564e8ef1c09f08d3e3244b652e61379ee5153a8ea014debce0490ac9f81ec8de  composer.phar" | sha256sum -c -
chmod +x composer.phar
ln -sf ../../composer.phar usr/bin/composer
cat >activate <<EOF
export PATH="$root/usr/bin:\$PATH"
export PHPRC="$root/php.ini" LD_LIBRARY_PATH="$root/usr/lib/x86_64-linux-gnu"
export COMPOSER_HOME="$root/composerhome" npm_config_cache="$root/npmcache"
EOF
source ./activate
php -v
composer --version
