<?php

namespace App;

// The Studio must never be framed by another site, and a password-reset URL
// must never leave in a Referer header.
final class AdminHeaders
{
    public function handle($request, $next)
    {
        $response = $next($request);
        $response->headers->set('Content-Security-Policy', "frame-ancestors 'none'; base-uri 'none'; object-src 'none'");
        $response->headers->set('X-Frame-Options', 'DENY');
        $response->headers->set('X-Content-Type-Options', 'nosniff');
        $response->headers->set('Referrer-Policy', 'same-origin');

        return $response;
    }
}
