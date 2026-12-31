#!/bin/bash
# How many visitors one small server can answer: nginx and PHP as in Laravel
# Cloud (34 workers), held to one processor. Runs only on a CI computer that is
# thrown away. Never point it at a server that people use.
set -euo pipefail
[ "${GITHUB_ACTIONS:-}" = true ] || { echo 'Only on a disposable CI computer.'; exit 1; }
here=$(cd "$(dirname "$0")" && pwd)
sed -i 's/^DB_DATABASE=.*/DB_DATABASE=kemer_test/; s/^DB_PASSWORD=.*/DB_PASSWORD=ci-only/; s/^LOG_LEVEL=.*/LOG_LEVEL=warning/' .env
export KEMER_TEST_LOCAL=yes
php artisan migrate --force -q
brand=$(php "$here/load-seed.php")
if [ -f scripts/build-management.php ]; then php scripts/build-management.php; ls -la bootstrap/cache/management.php; fi
sudo apt-get install -y -q nginx apache2-utils > /dev/null
sudo systemctl stop nginx apache2 2> /dev/null || true
sudo tee /etc/php/8.4/fpm/pool.d/www.conf > /dev/null <<C
[www]
user = $(id -un)
group = $(id -gn)
listen = 127.0.0.1:9000
pm = dynamic
pm.max_children = 34
pm.start_servers = 4
pm.min_spare_servers = 2
pm.max_spare_servers = 34
php_admin_value[opcache.enable] = 1
php_admin_value[memory_limit] = 128M
C
printf 'opcache.enable=1\nopcache.memory_consumption=128\nopcache.validate_timestamps=0\nopcache.max_accelerated_files=20000\n' | sudo tee /etc/php/8.4/fpm/conf.d/99-load.ini > /dev/null
sudo tee /etc/nginx/nginx.conf > /dev/null <<C
worker_processes 1;
events { worker_connections 1024; }
http {
  include mime.types;
  access_log off;
  server {
    listen 8080 backlog=2048;
    root $PWD/public;
    location / { try_files \$uri /index.php?\$query_string; }
    location ~ \.php$ {
      include fastcgi_params;
      fastcgi_param SCRIPT_FILENAME \$document_root\$fastcgi_script_name;
      fastcgi_pass 127.0.0.1:9000;
    }
  }
}
C
chmod o+x "$HOME" || true
sudo systemctl restart php8.4-fpm nginx
sudo systemctl set-property --runtime php8.4-fpm CPUQuota=100%
at="http://127.0.0.1:8080"
page="$at/embed/promo/$brand"
curl -fsS -i -H 'Origin: https://betting.example' "$page/state" | head -40
cat > public/look.php <<'P'
<?php
$s = opcache_get_status(false);
echo json_encode(['on' => $s['opcache_enabled'] ?? false, 'jit' => $s['jit']['enabled'] ?? null, 'files' => $s['opcache_statistics']['num_cached_scripts'] ?? 0, 'hits' => $s['opcache_statistics']['opcache_hit_rate'] ?? 0, 'used' => $s['memory_usage']['used_memory'] ?? 0, 'xdebug' => extension_loaded('xdebug'), 'pcov' => extension_loaded('pcov')]);
P
cat > public/time.php <<'P'
<?php
$t = [microtime(true)]; $n = ['autoload', 'app', 'config', 'boot'];
require __DIR__.'/../vendor/autoload.php'; $t[] = microtime(true);
$app = require __DIR__.'/../bootstrap/app.php'; $t[] = microtime(true);
$app->bootstrapWith([Illuminate\Foundation\Bootstrap\LoadEnvironmentVariables::class, Illuminate\Foundation\Bootstrap\LoadConfiguration::class]); $t[] = microtime(true);
$app->bootstrapWith([Illuminate\Foundation\Bootstrap\HandleExceptions::class, Illuminate\Foundation\Bootstrap\RegisterFacades::class, Illuminate\Foundation\Bootstrap\RegisterProviders::class, Illuminate\Foundation\Bootstrap\BootProviders::class]); $t[] = microtime(true);
foreach ($n as $i => $name) echo $name, ' ', round(($t[$i + 1] - $t[$i]) * 1000, 1), 'ms ';
P
sleep 1
row() { # name, visitors at once, seconds, more arguments of ab
  local name=$1 many=$2 time=$3; shift 3
  sleep 1
  ab -q -r -s 60 -k -c "$many" -t "$time" -n 1000000 "$@" > /tmp/ab 2>&1 || true
  awk -v n="$name" -v c="$many" '/Complete requests/{r=$3}/Non-2xx/{x=$3}/Requests per second/{q=$4}/  50%/{a=$2}/  95%/{b=$2}/  99%/{d=$2}END{printf "ROW %-22s together %-4s per second %-9s half %s ms, 95%% %s ms, 99%% %s ms, requests %s, refused %s\n",n,c,q,a,b,d,r,x+0}' /tmp/ab
}
o='Origin: https://betting.example'
ab -q -c 4 -n 60 "$page/state" > /dev/null
for many in 1 20 200; do row state $many 7 -H "$o" "$page/state"; done
row view 20 6 "$page/view"
row widget 20 6 "$page/widget"
row popup 20 6 "$page/popup"
row 'admin page' 5 5 "$at/admin"
row 'up' 5 5 "$at/up"
printf 'player=made-up-7' > /tmp/player
# One player may ask only sixty times a minute.
ab -q -c 10 -n 55 -p /tmp/player -T application/x-www-form-urlencoded -H "$o" "$page/player" | awk '/Non-2xx/{x=$3}/Requests per second/{q=$4}/  50%/{a=$2}END{printf "ROW player together 10 per second %s half %s ms refused %s\n",q,a,x+0}'
curl -s -o /dev/null -w 'ROW player %{http_code} %{time_total}s\n' -H "$o" -H 'Content-Type: application/json' -d '{"player":"made-up-7"}' "$page/player"
curl -s -o /dev/null -w 'ROW player again %{http_code} %{time_total}s\n' -H "$o" -H 'Content-Type: application/json' -d '{"player":"made-up-7"}' "$page/player"
for i in 1 2 3; do curl -s $at/time.php; echo; done | sed 's/^/ROW /'; curl -s $at/look.php | sed 's/^/ROW /'; echo
tail -5 storage/logs/laravel.log 2> /dev/null || true
