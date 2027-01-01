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
                    $fields[] = ['path' => mb_substr((string) $key, 0, 255), 'code' => 'invalid', 'message' => mb_substr((string) $message, 0, 500)];
                }
            }
            $message = match ($response->getStatusCode()) {
                404 => 'Resource unavailable.',
                500 => 'Internal error. Reference the request ID when contacting support.',
                default => $data['message'] ?? 'Request failed',
            };
            $response->setData(['request_id' => $id, 'message' => mb_substr($message, 0, 500), 'code' => 'http_'.$response->getStatusCode(), 'errors' => $fields] + array_intersect_key($data, array_flip(['current_version', 'current_etag', 'needs', 'problem'])));
        }

        return $response;
    }
}
