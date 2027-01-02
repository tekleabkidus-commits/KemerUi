#!/bin/bash
# How fast a published page with its pictures is when very many visitors come at
# once: nginx and PHP as in Laravel Cloud, held to two processors. Runs only on a
# CI computer that is thrown away. Never point it at a server that people use.
# load-home.sh <seconds> <visitors a minute>...
set -euo pipefail
[ "${GITHUB_ACTIONS:-}" = true ] || { echo 'Only on a disposable CI computer.'; exit 1; }
here=$(cd "$(dirname "$0")" && pwd)
seconds=$1; shift
sed -i 's/^DB_DATABASE=.*/DB_DATABASE=kemer_test/; s/^DB_PASSWORD=.*/DB_PASSWORD=ci-only/; s/^CACHE_STORE=.*/CACHE_STORE=file/; s/^SESSION_DRIVER=.*/SESSION_DRIVER=database/; s/^APP_ENV=.*/APP_ENV=production/; s/^APP_DEBUG=.*/APP_DEBUG=false/' .env
export KEMER_TEST_LOCAL=yes
[ -f public/build/manifest.json ] || { echo 'Build the pages first.'; exit 1; }
php artisan migrate --force -q
data=$(php "$here/load-home.php" seed)
sudo apt-get install -y -q nginx > /dev/null
sudo systemctl stop nginx apache2 2> /dev/null || true
sudo tee /etc/php/8.4/fpm/pool.d/www.conf > /dev/null <<C
[www]
user = $(id -un)
group = $(id -gn)
listen = /run/php/load.sock
listen.mode = 0666
listen.backlog = 4096
pm = static
pm.max_children = 120
php_admin_value[opcache.enable] = 1
C
printf 'opcache.enable=1\nopcache.memory_consumption=128\nopcache.validate_timestamps=0\nopcache.max_accelerated_files=20000\n' | sudo tee /etc/php/8.4/fpm/conf.d/99-load.ini > /dev/null
sudo tee /etc/nginx/nginx.conf > /dev/null <<C
user $(id -un);
worker_processes 2;
worker_rlimit_nofile 65536;
events { worker_connections 16384; }
http {
  include mime.types;
  access_log off;
  keepalive_requests 1000000;
  gzip on; gzip_types application/json; gzip_min_length 200;
  server {
    listen 8080 backlog=4096;
    root $PWD/public;
    location / { try_files \$uri /index.php?\$query_string; }
    location ~ \.php$ {
      include fastcgi_params;
      fastcgi_param SCRIPT_FILENAME \$document_root\$fastcgi_script_name;
      fastcgi_pass unix:/run/php/load.sock;
      fastcgi_buffers 16 64k;
      fastcgi_buffer_size 64k;
    }
  }
}
C
chmod o+x "$HOME" || true
# The rest of this computer is for the visitors and the database.
sudo tee /etc/systemd/system/load.slice > /dev/null <<C
[Slice]
CPUQuota=200%
CPUAccounting=yes
C
for one in php8.4-fpm nginx; do sudo mkdir -p /etc/systemd/system/$one.service.d; printf '[Service]\nSlice=load.slice\n' | sudo tee /etc/systemd/system/$one.service.d/load.conf > /dev/null; done
sudo systemctl daemon-reload
sudo systemctl restart php8.4-fpm nginx
ulimit -n 65536 2> /dev/null || true
php-fpm8.4 -m | grep -i 'opcache\|xdebug\|pcov' || echo 'no opcache'; php-fpm8.4 -i | grep '^opcache.enable \|^Loaded Conf\|99-load'; ls /etc/php/8.4/fpm/conf.d | grep -i opc || true
number=20 bad=0
for rate in "$@"; do
  # As after a deployment: nothing is kept yet when the visitors come.
  rm -rf storage/framework/cache/kept
  sudo systemctl restart php8.4-fpm
  node "$here/load-home.mjs" "$data" "$rate" "$seconds" "$number" || bad=1
  number=$((number + 1))
done
sort storage/logs/laravel.log 2> /dev/null | grep -o 'production\.[A-Z]*: .\{0,160\}' | sort | uniq -c | sort -rn | head -5 || true
exit $bad
