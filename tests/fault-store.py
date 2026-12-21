"""Disposable loopback S3 emulator plus a deliberately unreliable purge receiver."""
import json
from moto.server import DomainDispatcherApplication, create_backend_app
from werkzeug.serving import make_server
from werkzeug.wrappers import Request, Response

store = DomainDispatcherApplication(create_backend_app)
attempts = {}
writes = 0


@Request.application
def fault(request):
    global writes
    if request.path == '/purge':
        body = request.json
        key = body['release']
        assert request.headers['Idempotency-Key'] == key
        attempts[key] = attempts.get(key, 0) + 1
        if attempts[key] == 1:
            return Response(status=503)
        if attempts[key] == 2:
            return Response(json.dumps(body | {'status': 'queued'}), status=202)
        return Response(json.dumps(body | {'status': 'purged'}), content_type='application/json')
    if request.method == 'PUT' and '/artifacts/' in request.path:
        writes += 1
        if writes == 2:
            return Response('<Error><Code>AccessDenied</Code></Error>', status=403, content_type='application/xml')
    return Response.from_app(store, request.environ)


with make_server('127.0.0.1', 0, fault) as server:
    print(server.server_port, flush=True)
    server.serve_forever()
