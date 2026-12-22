<?php

namespace App;

use Illuminate\Support\Facades\DB;

class Once
{
    public function handle($r, $next)
    {
        $brand = $r->route('brand');
        $scope = Scope::check($brand, 'edit');
        $key = $r->header('Idempotency-Key');
        if (! $key) {
            return $next($r);
        }
        abort_if(strlen($key) > 128, 422);

        return DB::transaction(function () use ($r, $next, $brand, $key, $scope) {
            $actor = auth()->id();
            DB::table('workspaces')->whereId($scope->workspace)->sharedLock()->firstOrFail();
            DB::table('brands')->whereId($brand)->lockForUpdate()->firstOrFail();
            Scope::check($brand, 'edit');
            $digest = hash('sha256', $r->path().$r->getContent());
            $prior = DB::table('receipts')->whereBrand($brand)->whereActor($actor)->whereRequestKey($key)->first();
            if ($prior) {
                abort_if($prior->digest !== $digest, 409, 'Request key already used.');
                $body = json_decode($prior->response);

                return response()->json($body)->header('ETag', $body->etag);
            }
            $response = $next($r);
            if ($response->isSuccessful()) {
                DB::table('receipts')->insert(compact('brand', 'actor', 'digest') + ['request_key' => $key, 'response' => $response->getContent()]);
            }

            return $response;
        });
    }
}
