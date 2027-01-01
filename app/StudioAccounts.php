<?php

namespace App;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Str;

// The account selector chooses a cookie namespace, never an authenticated user.
// Every namespace still needs its own valid encrypted Laravel session cookie.
final class StudioAccounts
{
    public static function cookieName(string $base, ?string $context): string
    {
        return $context === null ? $base : $base.'_account_'.str_replace('-', '', $context);
    }

    private static function normalize($value): ?string
    {
        if ($value === 'default') {
            return null;
        }
        abort_unless(is_string($value) && Str::isUuid($value), 400, 'Invalid account context.');

        return strtolower($value);
    }

    private static function clearResolvedSession(): void
    {
        Auth::forgetGuards();
        app()->forgetInstance('auth.driver');
        app()->forgetInstance('session.store');
        app('session')->forgetDrivers();
    }

    public function handle(Request $request, $next)
    {
        $query = $request->query->all();
        $hasQuery = array_key_exists('_account', $query);
        $hasHeader = $request->headers->has('X-Studio-Account');
        $fromQuery = $hasQuery ? self::normalize($query['_account']) : null;
        $fromHeader = $hasHeader ? self::normalize($request->header('X-Studio-Account')) : null;
        abort_if($hasQuery && $hasHeader && $fromQuery !== $fromHeader, 400, 'Conflicting account context.');
        $context = $hasQuery ? $fromQuery : $fromHeader;
        $request->attributes->set('account_context', $context);

        if ($context === null) {
            return $next($request);
        }

        $base = config('session.cookie');
        config(['session.cookie' => self::cookieName($base, $context)]);
        self::clearResolvedSession();
        // An old default-account recaller must never sign a different slot in.
        $request->cookies->remove(Auth::guard()->getRecallerName());
        try {
            return $next($request);
        } finally {
            config(['session.cookie' => $base]);
            self::clearResolvedSession();
        }
    }
}
