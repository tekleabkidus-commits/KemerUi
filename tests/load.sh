#!/bin/bash
# How much one small server needs when very many visitors come at once: nginx and
# PHP as in Laravel Cloud, held to two processors. Runs only on a CI computer
# that is thrown away. Never point it at a server that people use.
# load.sh <none|live|signed> [visitors a minute] [minutes]
set -euo pipefail
[ "${GITHUB_ACTIONS:-}" = true ] || { echo 'Only on a disposable CI computer.'; exit 1; }
here=$(cd "$(dirname "$0")" && pwd)
case=$1 rate=${2:-20000} minutes=${3:-15}
sed -i 's/^DB_DATABASE=.*/DB_DATABASE=kemer_test/; s/^DB_PASSWORD=.*/DB_PASSWORD=ci-only/; s/^LOG_LEVEL=.*/LOG_LEVEL=warning/; s/^CACHE_STORE=.*/CACHE_STORE=redis/; s/^REDIS_CLIENT=.*/REDIS_CLIENT=predis/; s/^REDIS_HOST=.*/REDIS_HOST=127.0.0.1/; s/^APP_ENV=.*/APP_ENV=production/; s/^APP_DEBUG=.*/APP_DEBUG=false/' .env
export KEMER_TEST_LOCAL=yes
php artisan migrate --force -q
data=$(php "$here/load-seed.php" "$case")
php scripts/build-management.php
sudo apt-get install -y -q nginx > /dev/null
sudo systemctl stop nginx apache2 2> /dev/null || true
sudo tee /etc/php/8.4/fpm/pool.d/www.conf > /dev/null <<C
[www]
user = $(id -un)
group = $(id -gn)
listen = /run/php/load.sock
listen.mode = 0666
listen.backlog = 4096
pm = dynamic
pm.max_children = 120
pm.start_servers = 20
pm.min_spare_servers = 10
pm.max_spare_servers = 60
php_admin_value[opcache.enable] = 1
php_admin_value[memory_limit] = 128M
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
  set_real_ip_from 127.0.0.1; real_ip_header X-Forwarded-For;
  server {
    listen 8080 backlog=4096;
    root $PWD/public;
    location / { try_files \$uri /index.php?\$query_string; }
    location ~ \.php$ {
      include fastcgi_params;
      fastcgi_param SCRIPT_FILENAME \$document_root\$fastcgi_script_name;
      fastcgi_pass unix:/run/php/load.sock;
    }
  }
}
C
chmod o+x "$HOME" || true
# The server may use two processors, as the one of today. The rest is for the visitors and the database.
sudo tee /etc/systemd/system/load.slice > /dev/null <<C
[Slice]
CPUQuota=200%
CPUAccounting=yes
MemoryAccounting=yes
C
for one in php8.4-fpm nginx; do sudo mkdir -p /etc/systemd/system/$one.service.d; printf '[Service]\nSlice=load.slice\n' | sudo tee /etc/systemd/system/$one.service.d/load.conf > /dev/null; done
sudo systemctl daemon-reload
sudo systemctl restart php8.4-fpm nginx
redis=$(docker ps -q --filter ancestor=redis:7-alpine) database=$(docker ps -q --filter ancestor=postgres:17-alpine)
# As large as the one that is in use now, and it refuses when it is full.
docker exec "$redis" redis-cli config set maxmemory 250mb > /dev/null
docker exec "$redis" redis-cli config set maxmemory-policy noeviction > /dev/null
ulimit -n 65536 2> /dev/null || true
node "$here/load-visitors.mjs" "$data" "$case" "$rate" "$minutes" "$redis" "$database"
sort storage/logs/laravel.log 2> /dev/null | grep -o 'production\.[A-Z]*: .\{0,160\}' | sort | uniq -c | sort -rn | head -5 || true
