#!/usr/bin/env bash
# Disposable loopback services. Do not use retained databases or queues.
set -euo pipefail
cd "$(dirname "$0")/.."
source tests/isolated-services.sh
php artisan migrate --no-interaction --quiet
php artisan migrate:status | grep -E '00001[012]_.*Ran' | awk 'END {exit NR != 3}'
php artisan cms:audit-placements
# Private tmpfs allocation independent of the retained application disk.
python3 - "$@" <<'PYTHON'
import os, subprocess, sys, tempfile
if sys.argv[1:] not in ([], ['--loss-only']):
    raise SystemExit('Expected --loss-only or no arguments')
with tempfile.TemporaryDirectory(prefix="kemer-", dir="/dev/shm") as volume:
    subprocess.run(["php", "tests/queue-drill.php", *sys.argv[1:]], check=True,
                   env=dict(os.environ, KEMER_VOLUME=volume), timeout=480)
PYTHON
