<?php

namespace App;

use Illuminate\Http\Request;

/** Players see a change in the Promo codes place at once. */
final class PromoFresh
{
    public function handle(Request $r, $next)
    {
        $response = $next($r);
        if (! $r->isMethodSafe()) {
            PromoDelivery::forget($r->route('brand'));
        }

        return $response;
    }
}
