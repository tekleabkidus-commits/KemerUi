"""Disposable loopback S3 emulator plus a deliberately unreliable purge receiver."""
import json
import threading
import time
from moto.server import DomainDispatcherApplication, create_backend_app
from werkzeug.serving import make_server
from werkzeug.wrappers import Request, Response

store = DomainDispatcherApplication(create_backend_app)
attempts = {}
receipts = {}
lock = threading.Lock()
waiting = threading.Event()
writes = 0
slow_reads = 0
backlog = None


@Request.application
def fault(request):
    global writes, slow_reads, backlog
    if request.path == '/backlog' and request.method == 'POST':
        backlog = request.json['slow_release']
        return Response(status=204)
    if request.method == 'GET' and '/originals/' in request.path:
        with lock:
            slow_reads += 1
        time.sleep(1.25)
    if request.path == '/stats':
        with lock:
            return Response(json.dumps(dict(slow_reads=slow_reads, waiting=waiting.is_set(), attempts=attempts, receipts=receipts)),
                            content_type='application/json')
    if request.path == '/purge':
        body = request.json
        key = body['release']
        assert request.headers['Idempotency-Key'] == key
        with lock:
            number = attempts[key] = attempts.get(key, 0) + 1
        if number == 1:
            return Response(status=503)
        if number == 2:
            return Response(json.dumps(body | {'status': 'queued'}), status=202)
        if number == 3:
            return Response(json.dumps(body | {'status': 'purged', 'brand': 'mismatch'}),
                            content_type='application/json')
        # Emulate one completed invalidation, with the first final reply delayed
        # beyond the client's deadline. All replays use that same receipt.
        with lock:
            receipt = receipts.setdefault(key, body | {'status': 'purged'})
            assert body['brand'] == receipt['brand']
        if number == 4 and backlog in (None, key):
            waiting.set()
            time.sleep(3)
            waiting.clear()
        return Response(json.dumps(receipt), content_type='application/json')
    if request.method == 'PUT' and '/artifacts/' in request.path:
        writes += 1
        if writes == 2:
            return Response('<Error><Code>AccessDenied</Code></Error>', status=403, content_type='application/xml')
    return Response.from_app(store, request.environ)


with make_server('127.0.0.1', 0, fault, threaded=True) as server:
    print(server.server_port, flush=True)
    server.serve_forever()
