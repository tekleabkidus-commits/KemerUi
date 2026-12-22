#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
source tests/isolated-services.sh
export CMS_FORMS_ENABLED=false
# Two independent kernels, one isolated Redis and a unique test address.
python3 - <<'PY'
import concurrent.futures, json, re, subprocess, urllib.request, urllib.error, uuid
servers = []
try:
    urls = []
    for _ in range(2):
        p = subprocess.Popen(["php","-S","127.0.0.1:0","../vendor/laravel/framework/src/Illuminate/Foundation/resources/server.php"],
                             cwd="public", stderr=subprocess.PIPE, text=True)
        servers.append(p)
        URLs = re.search(r"http://127\.0\.0\.1:\d+", p.stderr.readline())
        urls.append(URLs.group())
    def request(i):
        url = urls[i % 2] + "/public/v1/forms/" + str(uuid.uuid4()) + "/submissions"
        try:
            urllib.request.urlopen(url, data=b"{}", timeout=12)
            raise AssertionError("Unexpected collection")
        except urllib.error.HTTPError as e:
            assert e.headers["X-Request-ID"] == json.load(e)["request_id"]
            assert "no-store" in e.headers["Cache-Control"]
            if e.code == 429:
                assert int(e.headers["Retry-After"]) >= 0
            return e.code
    with concurrent.futures.ThreadPoolExecutor(2) as pool:
        results = list(pool.map(request, range(12)))
    assert sorted(results) == [403]*8 + [429]*4, results
    print("Two HTTP processes, shared Redis, collection off. Eight denials then four throttles.", results)
finally:
    for p in servers:
        p.terminate()
        p.wait(timeout=5)
PY
