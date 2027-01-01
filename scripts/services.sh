#!/usr/bin/env bash
# Loopback-only development services. Never source the application .env as a shell script.
set -euo pipefail
cd "$(dirname "$0")/.."
umask 077
if ! test -f .env; then
  test ! -e .env
  if docker container inspect kemer-db >/dev/null 2>&1 ||
     docker volume inspect kemer-pg >/dev/null 2>&1 ||
     docker container inspect kemer-cache >/dev/null 2>&1 ||
     [[ -n "$(find storage/app/private -type f ! -name .gitignore -print -quit)" ]]; then
    echo "Restore the matching local .env and APP_KEY before reusing retained data." >&2
    exit 1
  fi
  password=$(openssl rand -hex 24)
  sed "s/^DB_PASSWORD=.*/DB_PASSWORD=$password/" .env.example > .env
fi
if docker container inspect kemer-db >/dev/null 2>&1; then
  docker start kemer-db >/dev/null
else
  password=$(sed -n 's/^DB_PASSWORD=//p' .env)
  [[ "$password" =~ ^[a-zA-Z0-9_-]{20,}$ ]] || { echo 'Set a strong local DB_PASSWORD using letters, digits, underscores or hyphens.' >&2; exit 1; }
  docker run -d --name kemer-db -e POSTGRES_PASSWORD="$(openssl rand -hex 32)" -p 127.0.0.1:5432:5432 -v kemer-pg:/var/lib/postgresql/data postgres:17-alpine
  for i in {1..60}; do
    docker exec kemer-db pg_isready -h 127.0.0.1 -U postgres >/dev/null && break
    sleep 1
  done
  docker exec -i kemer-db psql -v ON_ERROR_STOP=1 -U postgres <<SQL
SELECT 'CREATE ROLE kemer LOGIN PASSWORD ''$password''' WHERE NOT EXISTS (SELECT FROM pg_roles WHERE rolname='kemer') \gexec
SELECT 'CREATE DATABASE kemer OWNER kemer' WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname='kemer') \gexec
SELECT 'CREATE DATABASE kemer_test OWNER kemer' WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname='kemer_test') \gexec
SQL
fi
if docker container inspect kemer-cache >/dev/null 2>&1; then
  docker start kemer-cache >/dev/null
else
  docker run -d --name kemer-cache -p 127.0.0.1:6379:6379 redis:7-alpine
fi
