<?php

namespace App;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class AuditDenials
{
    public function handle(Request $request, $next)
    {
        // Record after downstream transactions have rolled back. Never persist
        // submitted IDs, URLs, request bodies or exception messages.
        $response = $next($request);
        $brand = $request->route('brandId') ?? $request->route('brand');
        $status = $response->getStatusCode();
        if ($brand && in_array($status, [403, 404], true)) {
            $actor = $request->user()->id;
            $visible = Scope::brands($actor)->where('b.id', $brand)->exists();
            $route = $request->route();
            DB::table('audit')->insert([
                'actor' => $actor,
                'brand' => $visible ? $brand : null,
                'event' => 'access '.$request->method().' '.($route->getName() ?: $route->uri()),
                'target' => $visible ? $brand : 'unavailable',
                'result' => $status === 403 ? 'denied' : 'unavailable',
            ]);
        }

        return $response;
    }
}
