<?php

namespace App;

use Closure;
use Illuminate\Auth\AuthenticationException;
use Illuminate\Http\Request;
use Illuminate\Session\Middleware\AuthenticateSession;

final class StudioSignIn extends AuthenticateSession
{
    public const COOKIE_DAYS = 365;

    public static function persistent(Request $request): bool
    {
        $user = $request->user();

        return config('cms.persistent_sign_in') === true && config('session.driver') === 'database'
            && $user && $request->hasSession()
            && $request->session()->get('password_authenticated') === $user->id
            && (! SecondFactor::required($user) || SecondFactor::verified($request));
    }

    public function handle($request, Closure $next)
    {
        // Fresh credentials may replace a stale login in this slot. Other slots
        // have separate cookies and are not affected by that password attempt.
        if (! $request->hasSession() || ! $request->session()->has('password_authenticated')
            || ($request->is('api/v1/session') && $request->isMethod('post'))) {
            return $next($request);
        }
        $user = $request->user();
        if ($user && $request->session()->get('password_authenticated') !== $user->id) {
            $this->guard()->logoutCurrentDevice();
            $request->session()->invalidate();
            $request->session()->regenerateToken();
            throw new AuthenticationException;
        }

        // Use Laravel's existing password fingerprint comparison and logout
        // behavior. A changed password cannot keep an indefinite session valid.
        return parent::handle($request, $next);
    }
}
