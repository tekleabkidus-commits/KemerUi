<?php

namespace App;

use Illuminate\Http\JsonResponse;
use Illuminate\Support\Str;

class ApiHeaders
{
    public function handle($request, $next)
    {
        $response = $next($request);
        if (! $request->is('api/*', 'public/v1/*')) {
            return $response;
        }
        $id = (string) Str::uuid();
        $response->headers->set('X-Request-ID', $id);
        $response->headers->set('Cache-Control', 'private, no-store');
        if ($response->getStatusCode() >= 400 && $response instanceof JsonResponse) {
            $data = $response->getData(true);
            $fields = [];
            foreach ($data['errors'] ?? [] as $key => $messages) {
                foreach ((array) $messages as $message) {
                    $fields[] = ['path' => $key, 'code' => 'invalid', 'message' => $message];
                }
            }
            $response->setData(['request_id' => $id, 'message' => $data['message'] ?? 'Request failed', 'code' => 'http_'.$response->getStatusCode(), 'errors' => $fields] + array_intersect_key($data, array_flip(['current_version', 'current_etag'])));
        }

        return $response;
    }
}
